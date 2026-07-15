import { ContractService } from "./contract";

export class UI {
  private svc: ContractService;
  private currentAccount: string = "";

  constructor(svc: ContractService) {
    this.svc = svc;
  }

  // ─── Toasts ───

  showToast(message: string, type: "success" | "error" | "info" = "info") {
    const container = document.getElementById("toast-container")!;
    const toast = document.createElement("div");
    toast.className = `toast toast--${type}`;
    const icons: Record<string, string> = {
      success: "✅",
      error: "❌",
      info: "info",
    };
    toast.innerHTML = `<span>${icons[type]}</span> ${message}`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.classList.add("toast--exit");
      setTimeout(() => toast.remove(), 300);
    }, 5000);
  }

  // ─── Wallet UI ───

  setConnecting(loading: boolean) {
    const connectBtn = document.getElementById("connect-wallet-btn")!;
    const walletText = document.getElementById("wallet-text")!;

    if (loading) {
      connectBtn.setAttribute("disabled", "true");
      walletText.innerHTML = '<span class="spinner" style="width:14px;height:14px"></span> Connecting…';
    } else {
      connectBtn.removeAttribute("disabled");
    }
  }

  updateWalletUI(address: string, networkName: string, chainId: number) {
    this.currentAccount = address;
    const walletText = document.getElementById("wallet-text")!;
    const networkBadge = document.getElementById("network-badge")!;
    const connectBtn = document.getElementById("connect-wallet-btn")!;
    const networkNameEl = document.getElementById("network-name")!;

    walletText.textContent = this.svc.shortenAddress(address);
    networkBadge.classList.remove("hidden");
    connectBtn.classList.remove("btn-glow");
    connectBtn.style.background = "rgba(255,255,255,0.06)";
    connectBtn.style.boxShadow = "none";

    // Update the network badge appearance based on network
    const networkDot = networkBadge.querySelector(".network-dot") as HTMLElement;

    if (chainId === 137) {
      networkNameEl.textContent = "Polygon Mainnet";
      networkBadge.style.borderColor = "rgba(130, 71, 229, 0.3)";
      networkBadge.style.background = "rgba(130, 71, 229, 0.08)";
      networkNameEl.style.color = "#8247e5";
      if (networkDot) networkDot.style.background = "#8247e5";
    } else if (chainId === 80002) {
      networkNameEl.textContent = "Polygon Amoy";
      networkBadge.style.borderColor = "rgba(130, 71, 229, 0.3)";
      networkBadge.style.background = "rgba(130, 71, 229, 0.08)";
      networkNameEl.style.color = "#8247e5";
      if (networkDot) networkDot.style.background = "#8247e5";
    } else if (chainId === 31337) {
      networkNameEl.textContent = "Localhost";
      networkBadge.style.borderColor = "rgba(16, 185, 129, 0.2)";
      networkBadge.style.background = "rgba(16, 185, 129, 0.08)";
      networkNameEl.style.color = "#10b981";
      if (networkDot) networkDot.style.background = "#10b981";
    } else {
      networkNameEl.textContent = networkName;
    }

    // Show role badge
    this.updateRoleBadge();
  }

  resetWalletUI() {
    this.currentAccount = "";
    const walletText = document.getElementById("wallet-text")!;
    const networkBadge = document.getElementById("network-badge")!;
    const connectBtn = document.getElementById("connect-wallet-btn")!;
    const roleBadge = document.getElementById("role-badge");

    walletText.textContent = "Connect Wallet";
    networkBadge.classList.add("hidden");
    connectBtn.classList.add("btn-glow");
    connectBtn.style.background = "";
    connectBtn.style.boxShadow = "";
    if (roleBadge) roleBadge.remove();
  }

  private async updateRoleBadge() {
    try {
      const roleName = await this.svc.getRoleName(this.currentAccount);
      let existing = document.getElementById("role-badge");
      if (!existing) {
        existing = document.createElement("div");
        existing.id = "role-badge";
        existing.className = "role-badge";
        document.getElementById("network-badge")!.parentElement!.insertBefore(
          existing,
          document.getElementById("connect-wallet-btn")
        );
      }

      if (roleName !== "None") {
        existing.textContent = `🏷️ ${roleName}`;
        existing.style.display = "";
      } else {
        existing.textContent = "🏷️ No Role";
        existing.style.display = "";
      }
    } catch {
      // Ignore if contract not available
    }
  }

  // ─── Stats ───

  async updateStats() {
    try {
      const count = await this.svc.getProductCount();
      let created = 0, transit = 0, delivered = 0, verified = 0;

      if (count > 0) {
        const products = await this.svc.getProducts(1, count);
        for (const p of products) {
          const status = Number(p.status);
          if (status === 0) created++;
          else if (status === 1) transit++;
          else if (status === 2) delivered++;
          else if (status === 3) verified++;
        }
      }

      this.animateCounter("stat-total", count);
      this.animateCounter("stat-created", created);
      this.animateCounter("stat-transit", transit);
      this.animateCounter("stat-delivered", delivered);
      this.animateCounter("stat-verified", verified);
    } catch (err) {
      console.error("Failed to update stats:", err);
    }
  }

  private animateCounter(elementId: string, target: number) {
    const el = document.getElementById(elementId)!;
    const current = parseInt(el.textContent || "0");
    if (current === target) return;

    const duration = 600;
    const start = performance.now();

    const tick = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = Math.round(current + (target - current) * eased).toString();
      if (progress < 1) requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);
  }

  // ─── Product Grid ───

  async renderProducts() {
    const grid = document.getElementById("products-grid")!;
    const emptyState = document.getElementById("empty-state")!;

    try {
      const count = await this.svc.getProductCount();

      if (count === 0) {
        grid.innerHTML = "";
        grid.appendChild(emptyState);
        emptyState.style.display = "";
        return;
      }

      const products = await this.svc.getProducts(1, count);
      grid.innerHTML = "";

      products.forEach((p: any, index: number) => {
        const card = this.createProductCard(p, index);
        grid.appendChild(card);
      });
    } catch (err) {
      console.error("Failed to render products:", err);
    }
  }

  private createProductCard(product: any, index: number): HTMLElement {
    const statusNum = Number(product.status);
    const statusLabel = this.svc.STATUS_LABELS[statusNum];
    const statusClass = this.svc.STATUS_CLASSES[statusNum];

    const card = document.createElement("div");
    card.className = "product-card";
    card.style.animationDelay = `${index * 80}ms`;

    const explorerLink = this.svc.getExplorerLink("address", product.currentOwner);
    const ownerDisplay = explorerLink
      ? `<a href="${explorerLink}" target="_blank" class="owner-link">${this.svc.shortenAddress(product.currentOwner)}</a>`
      : this.svc.shortenAddress(product.currentOwner);

    card.innerHTML = `
      <div class="product-card-header">
        <span class="product-id">ID #${product.id.toString().padStart(4, "0")}</span>
        <span class="status-badge status-badge--${statusClass}">${statusLabel}</span>
      </div>
      <h3 class="product-name">${this.escapeHtml(product.name)}</h3>
      <p class="product-origin">📍 ${this.escapeHtml(product.origin)}</p>
      <div class="product-meta">
        <span class="product-owner">👤 ${ownerDisplay}</span>
        <span class="product-date">🕐 ${this.svc.formatTimestamp(product.createdAt)}</span>
      </div>
    `;

    card.addEventListener("click", () => this.openProductModal(Number(product.id)));
    return card;
  }

  // ─── Product Modal ───

  async openProductModal(productId: number) {
    const overlay = document.getElementById("modal-overlay")!;
    const content = document.getElementById("modal-content")!;

    try {
      const product = await this.svc.getProduct(productId);
      const history = await this.svc.getShipmentHistory(productId);
      const statusNum = Number(product.status);
      const statusLabel = this.svc.STATUS_LABELS[statusNum];
      const statusClass = this.svc.STATUS_CLASSES[statusNum];
      const isOwner = product.currentOwner.toLowerCase() === this.currentAccount.toLowerCase();

      const explorerLink = this.svc.getExplorerLink("address", product.currentOwner);
      const ownerDisplay = explorerLink
        ? `<a href="${explorerLink}" target="_blank" style="color: var(--accent-indigo); text-decoration: none;">${this.svc.shortenAddress(product.currentOwner)}</a>`
        : `<code>${this.svc.shortenAddress(product.currentOwner)}</code>`;

      let html = `
        <div class="modal-product-header">
          <h2>${this.escapeHtml(product.name)}</h2>
          <div class="modal-product-meta">
            <span>🆔 Product #${product.id.toString().padStart(4, "0")}</span>
            <span>📍 ${this.escapeHtml(product.origin)}</span>
            <span class="status-badge status-badge--${statusClass}">${statusLabel}</span>
          </div>
          <div class="modal-product-meta" style="margin-top: 8px">
            <span>👤 Owner: ${ownerDisplay}</span>
            <span>🕐 Created: ${this.svc.formatTimestamp(product.createdAt)}</span>
          </div>
        </div>

        <div class="timeline">
          <h3 class="timeline-title">📋 Shipment History</h3>
          ${history.map((evt: any, i: number) => {
            const evtStatusNum = Number(evt.status);
            const evtStatusClass = this.svc.STATUS_CLASSES[evtStatusNum];
            const evtStatusLabel = this.svc.STATUS_LABELS[evtStatusNum];
            const isLast = i === history.length - 1;
            const handlerLink = this.svc.getExplorerLink("address", evt.handler);
            const handlerDisplay = handlerLink
              ? `<a href="${handlerLink}" target="_blank" style="color: inherit; text-decoration: underline;">${this.svc.shortenAddress(evt.handler)}</a>`
              : this.svc.shortenAddress(evt.handler);

            return `
              <div class="timeline-item" style="animation-delay: ${i * 100}ms">
                <div class="timeline-marker">
                  <div class="timeline-dot timeline-dot--${evtStatusClass}"></div>
                  ${!isLast ? '<div class="timeline-line"></div>' : ''}
                </div>
                <div class="timeline-content">
                  <h4>${evtStatusLabel}</h4>
                  <p>${this.escapeHtml(evt.notes)}</p>
                  <div class="timeline-details">
                    <span>📍 ${this.escapeHtml(evt.location)}</span>
                    <span>👤 ${handlerDisplay}</span>
                    <span>🕐 ${this.svc.formatTimestamp(evt.timestamp)}</span>
                  </div>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      `;

      // Action forms (only for owner)
      if (isOwner) {
        html += `
          <div class="modal-actions">
            <h3>⚡ Actions</h3>
            <div class="action-tabs">
              <button class="action-tab active" data-tab="transfer" id="tab-transfer">Transfer</button>
              <button class="action-tab" data-tab="status" id="tab-status">Update Status</button>
            </div>

            <!-- Transfer Form -->
            <form id="transfer-form" class="action-form" data-product-id="${productId}">
              <div class="form-row">
                <div class="form-group">
                  <label for="transfer-target">Recipient Address</label>
                  <input type="text" id="transfer-target" placeholder="0x..." required pattern="^0x[a-fA-F0-9]{40}$" />
                </div>
                <div class="form-group">
                  <label for="transfer-location">Current Location</label>
                  <input type="text" id="transfer-location" placeholder="e.g. Distribution Hub" required />
                </div>
              </div>
              <div class="form-group">
                <label for="transfer-notes">Notes</label>
                <input type="text" id="transfer-notes" placeholder="e.g. Shipped via express freight" />
              </div>
              <button type="submit" class="btn btn-primary btn-full">
                🔄 Transfer Ownership
              </button>
            </form>

            <!-- Status Form -->
            <form id="status-form" class="action-form" data-product-id="${productId}" style="display: none">
              <div class="form-row">
                <div class="form-group">
                  <label for="status-select">New Status</label>
                  <select id="status-select" required>
                    ${this.svc.STATUS_LABELS.map((label, i) => {
                      if (i <= statusNum) return "";
                      return `<option value="${i}">${label}</option>`;
                    }).join("")}
                  </select>
                </div>
                <div class="form-group">
                  <label for="status-location">Location</label>
                  <input type="text" id="status-location" placeholder="e.g. Warehouse B" required />
                </div>
              </div>
              <div class="form-group">
                <label for="status-notes">Notes</label>
                <input type="text" id="status-notes" placeholder="e.g. Quality check passed" />
              </div>
              <button type="submit" class="btn btn-primary btn-full">
                ✅ Update Status
              </button>
            </form>
          </div>
        `;
      } else {
        html += `
          <div class="modal-actions">
            <div class="not-owner-notice">
              <p>🔒 You are not the current owner of this product. Only the owner can transfer or update status.</p>
            </div>
          </div>
        `;
      }

      content.innerHTML = html;
      overlay.classList.remove("hidden");

      // Bind tab switching
      const tabTransfer = document.getElementById("tab-transfer");
      const tabStatus = document.getElementById("tab-status");
      const transferForm = document.getElementById("transfer-form") as HTMLFormElement;
      const statusForm = document.getElementById("status-form") as HTMLFormElement;

      if (tabTransfer && tabStatus) {
        tabTransfer.addEventListener("click", () => {
          tabTransfer.classList.add("active");
          tabStatus.classList.remove("active");
          if (transferForm) transferForm.style.display = "";
          if (statusForm) statusForm.style.display = "none";
        });

        tabStatus.addEventListener("click", () => {
          tabStatus.classList.add("active");
          tabTransfer.classList.remove("active");
          if (statusForm) statusForm.style.display = "";
          if (transferForm) transferForm.style.display = "none";
        });
      }

      // Bind transfer form
      if (transferForm) {
        transferForm.addEventListener("submit", async (e) => {
          e.preventDefault();
          const targetAddress = (document.getElementById("transfer-target") as HTMLInputElement).value.trim();
          const location = (document.getElementById("transfer-location") as HTMLInputElement).value;
          const notes = (document.getElementById("transfer-notes") as HTMLInputElement).value || "Ownership transferred";
          const pid = parseInt(transferForm.dataset.productId || "0");

          try {
            this.showToast(`Transferring to ${this.svc.shortenAddress(targetAddress)}...`, "info");
            const receipt = await this.svc.transferProduct(pid, targetAddress, location, notes);
            const txLink = receipt ? this.svc.getExplorerLink("tx", receipt.hash) : "";
            const msg = txLink
              ? `Product transferred! <a href="${txLink}" target="_blank" style="color: inherit; text-decoration: underline;">View Tx ↗</a>`
              : "Product transferred successfully!";
            this.showToast(msg, "success");
            this.closeModal();
            await this.refresh();
          } catch (err: any) {
            this.showToast(`Transfer failed: ${err.reason || err.message}`, "error");
          }
        });
      }

      // Bind status form
      if (statusForm) {
        statusForm.addEventListener("submit", async (e) => {
          e.preventDefault();
          const status = parseInt((document.getElementById("status-select") as HTMLSelectElement).value);
          const location = (document.getElementById("status-location") as HTMLInputElement).value;
          const notes = (document.getElementById("status-notes") as HTMLInputElement).value || "Status updated";
          const pid = parseInt(statusForm.dataset.productId || "0");

          try {
            this.showToast("Submitting status update…", "info");
            const receipt = await this.svc.updateStatus(pid, status, location, notes);
            const txLink = receipt ? this.svc.getExplorerLink("tx", receipt.hash) : "";
            const msg = txLink
              ? `Status updated! <a href="${txLink}" target="_blank" style="color: inherit; text-decoration: underline;">View Tx ↗</a>`
              : "Status updated successfully!";
            this.showToast(msg, "success");
            this.closeModal();
            await this.refresh();
          } catch (err: any) {
            this.showToast(`Status update failed: ${err.reason || err.message}`, "error");
          }
        });
      }
    } catch (err: any) {
      this.showToast(`Failed to load product: ${err.message}`, "error");
    }
  }

  closeModal() {
    document.getElementById("modal-overlay")!.classList.add("hidden");
  }

  async refresh() {
    await Promise.all([this.updateStats(), this.renderProducts()]);
  }

  private escapeHtml(str: string): string {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }
}
