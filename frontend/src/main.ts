import "./style.css";
import { ContractService } from "./contract";
import { UI } from "./ui";

const svc = new ContractService();
const ui = new UI(svc);

const connectBtn = document.getElementById("connect-wallet-btn")!;
connectBtn.addEventListener("click", async () => {
  await connectWallet();
});

async function connectWallet() {
  if (!svc.hasMetaMask()) {
    ui.showToast("MetaMask not detected! Please install MetaMask to continue.", "error");
    window.open("https://metamask.io/download/", "_blank");
    return;
  }

  try {
    ui.setConnecting(true);
    const { address, chainId, networkName } = await svc.connectWallet();

    if (!svc.isSupportedNetwork()) {
      ui.showToast(`Unsupported network (${networkName}). Switching to Polygon Amoy...`, "info");
      try {
        await svc.switchToPolygonAmoy();
        const result = await svc.connectWallet();
        ui.updateWalletUI(result.address, result.networkName, result.chainId);
        ui.showToast(`Connected to ${result.networkName}`, "success");
        await ui.refresh();
      } catch (switchErr: any) {
        ui.showToast(`Failed to switch network: ${switchErr.message}`, "error");
      }
    } else {
      ui.updateWalletUI(address, networkName, chainId);
      ui.showToast(`Connected to ${networkName}`, "success");
      await ui.refresh();
    }
  } catch (err: any) {
    const message = err?.message || "Unknown connection error";
    if (message.includes("No contract deployment")) {
      ui.showToast("Contract deployment details were not found. Deploy the contract first.", "error");
    } else if (message.includes("SupplyChain contract is not deployed on the connected network")) {
      ui.showToast(
        `${message} Run the deploy script for the same network your wallet is using, then reconnect.`,
        "error"
      );
    } else {
      ui.showToast(`Connection failed: ${message}`, "error");
    }
  } finally {
    ui.setConnecting(false);
  }
}

svc.onAccountsChanged(async (accounts: string[]) => {
  if (accounts.length === 0) {
    ui.resetWalletUI();
    ui.showToast("Wallet disconnected", "info");
  } else {
    await connectWallet();
  }
});

svc.onChainChanged(() => {
  window.location.reload();
});

const createForm = document.getElementById("create-form") as HTMLFormElement;
createForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  if (!svc.isConnected()) {
    ui.showToast("Please connect your wallet first!", "error");
    return;
  }

  const nameInput = document.getElementById("product-name") as HTMLInputElement;
  const originInput = document.getElementById("product-origin") as HTMLInputElement;

  const name = nameInput.value.trim();
  const origin = originInput.value.trim();

  if (!name || !origin) {
    ui.showToast("Please fill in all fields", "error");
    return;
  }

  const createBtn = document.getElementById("create-btn")!;
  createBtn.setAttribute("disabled", "true");
  createBtn.innerHTML = '<span class="spinner"></span> Submitting to Polygon...';

  try {
    const receipt = await svc.createProduct(name, origin);
    const txLink = receipt ? svc.getExplorerLink("tx", receipt.hash) : "";
    const msg = txLink
      ? `"${name}" registered! <a href="${txLink}" target="_blank" style="color: inherit; text-decoration: underline;">View Tx</a>`
      : `"${name}" registered on the blockchain!`;

    ui.showToast(msg, "success");
    nameInput.value = "";
    originInput.value = "";
    await ui.refresh();
  } catch (err: any) {
    const message = err?.reason || err?.message || "Unknown transaction error";
    if (typeof message === "string" && message.includes("SupplyChain contract is not deployed on the connected network")) {
      ui.showToast(
        `Failed: ${message} Deploy the contract to this network and reconnect before registering products.`,
        "error"
      );
    } else {
      ui.showToast(`Failed: ${message}`, "error");
    }
  } finally {
    createBtn.removeAttribute("disabled");
    createBtn.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>
      Register on Blockchain
    `;
  }
});

const refreshBtn = document.getElementById("refresh-btn")!;
refreshBtn.addEventListener("click", async () => {
  if (!svc.isConnected()) {
    ui.showToast("Connect your wallet first!", "error");
    return;
  }

  ui.showToast("Refreshing data...", "info");
  await ui.refresh();
});

const modalOverlay = document.getElementById("modal-overlay")!;
const modalClose = document.getElementById("modal-close")!;

modalClose.addEventListener("click", () => ui.closeModal());
modalOverlay.addEventListener("click", (e) => {
  if (e.target === modalOverlay) ui.closeModal();
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") ui.closeModal();
});

(async () => {
  if (svc.hasMetaMask()) {
    try {
      const accounts = await window.ethereum.request({ method: "eth_accounts" });
      if (accounts.length > 0) {
        await connectWallet();
      }
    } catch {
      // Ignore silent auto-connect failures.
    }
  }
})();
