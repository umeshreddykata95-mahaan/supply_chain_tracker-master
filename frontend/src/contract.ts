import { ethers } from "ethers";

// ─── Network Configuration ───
const NETWORKS: Record<number, { name: string; rpcUrl: string; explorer: string; currency: string }> = {
  80002: {
    name: "Polygon Amoy Testnet",
    rpcUrl: "https://rpc-amoy.polygon.technology",
    explorer: "https://amoy.polygonscan.com",
    currency: "MATIC",
  },
  137: {
    name: "Polygon Mainnet",
    rpcUrl: "https://polygon-rpc.com",
    explorer: "https://polygonscan.com",
    currency: "MATIC",
  },
  31337: {
    name: "Localhost (Hardhat)",
    rpcUrl: "http://127.0.0.1:8545",
    explorer: "",
    currency: "ETH",
  },
};

// Supported chain IDs
const SUPPORTED_CHAIN_IDS = [80002, 137, 31337];

// Default target network (Polygon Amoy for testing)
const TARGET_CHAIN_ID = 80002;

// Fallback ABI
const SUPPLY_CHAIN_ABI = [
  "function createProduct(string calldata _name, string calldata _origin) external returns (uint256 id)",
  "function transferProduct(uint256 _productId, address _newOwner, string calldata _location, string calldata _notes) external",
  "function updateStatus(uint256 _productId, uint8 _status, string calldata _location, string calldata _notes) external",
  "function getProduct(uint256 _productId) external view returns (tuple(uint256 id, string name, string origin, address currentOwner, uint256 createdAt, uint8 status))",
  "function getShipmentHistory(uint256 _productId) external view returns (tuple(uint256 timestamp, string location, address handler, uint8 status, string notes)[])",
  "function getProducts(uint256 _offset, uint256 _limit) external view returns (tuple(uint256 id, string name, string origin, address currentOwner, uint256 createdAt, uint8 status)[])",
  "function productCount() external view returns (uint256)",
  "function admin() external view returns (address)",
  "function getRole(address _account) external view returns (uint8)",
  "function getRoleName(address _account) external view returns (string)",
  "function assignRole(address _account, uint8 _role) external",
  "event ProductCreated(uint256 indexed productId, string name, string origin, address indexed owner, uint256 timestamp)",
  "event ProductTransferred(uint256 indexed productId, address indexed previousOwner, address indexed newOwner, string location, uint256 timestamp)",
  "event StatusUpdated(uint256 indexed productId, uint8 previousStatus, uint8 newStatus, string location, uint256 timestamp)",
];

declare global {
  interface Window {
    ethereum?: any;
  }
}

export class ContractService {
  private provider: ethers.BrowserProvider | ethers.JsonRpcProvider | null = null;
  private signer: ethers.Signer | null = null;
  private contract: ethers.Contract | null = null;
  private contractAddress: string = "";
  private deploymentNetworkName: string = "";
  private deploymentChainId: number | null = null;
  private connectedAddress: string = "";
  private chainId: number = 0;

  public readonly STATUS_LABELS = ["Created", "In Transit", "Delivered", "Verified"];
  public readonly STATUS_CLASSES = ["created", "intransit", "delivered", "verified"];
  public readonly ROLE_LABELS = ["None", "Manufacturer", "Distributor", "Retailer"];

  // ─── MetaMask Detection ───

  hasMetaMask(): boolean {
    return typeof window.ethereum !== "undefined";
  }

  // ─── Connect Wallet ───

  async connectWallet(): Promise<{ address: string; chainId: number; networkName: string }> {
    if (!this.hasMetaMask()) {
      throw new Error("MetaMask is not installed. Please install MetaMask to use this app.");
    }

    // Request account access
    this.provider = new ethers.BrowserProvider(window.ethereum);
    await window.ethereum.request({ method: "eth_requestAccounts" });

    this.signer = await this.provider.getSigner();
    this.connectedAddress = await this.signer.getAddress();

    // Get network info
    const network = await this.provider.getNetwork();
    this.chainId = Number(network.chainId);

    // Load contract
    await this.loadContract();

    const networkInfo = NETWORKS[this.chainId];
    const networkName = networkInfo?.name || `Unknown (${this.chainId})`;

    return {
      address: this.connectedAddress,
      chainId: this.chainId,
      networkName,
    };
  }

  // ─── Switch to Polygon Amoy ───

  async switchToPolygonAmoy(): Promise<void> {
    if (!window.ethereum) throw new Error("MetaMask not found");

    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: "0x" + TARGET_CHAIN_ID.toString(16) }],
      });
    } catch (switchError: any) {
      // Chain not added to MetaMask — add it
      if (switchError.code === 4902) {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: "0x" + TARGET_CHAIN_ID.toString(16),
              chainName: "Polygon Amoy Testnet",
              nativeCurrency: { name: "MATIC", symbol: "MATIC", decimals: 18 },
              rpcUrls: ["https://rpc-amoy.polygon.technology"],
              blockExplorerUrls: ["https://amoy.polygonscan.com"],
            },
          ],
        });
      } else {
        throw switchError;
      }
    }
  }

  // ─── Load Contract ───

  private async loadContract(): Promise<void> {
    // Try to load deployment info
    try {
      const deploymentModule = await import("./deployment.json");
      const deployment = (deploymentModule.default ?? deploymentModule) as {
        address: string;
        network?: string;
        chainId?: number;
      };
      this.contractAddress = deployment.address;
      this.deploymentNetworkName = deployment.network || "";
      this.deploymentChainId = typeof deployment.chainId === "number" ? deployment.chainId : null;
    } catch {
      this.contractAddress = "";
      this.deploymentNetworkName = "";
      this.deploymentChainId = null;
    }

    if (!this.contractAddress) {
      throw new Error("No contract deployment found. Please deploy the contract first.");
    }

    if (!this.provider) {
      throw new Error("Provider not initialized");
    }

    const deployedCode = await this.provider.getCode(this.contractAddress);
    if (!deployedCode || deployedCode === "0x") {
      const deployedOn =
        this.deploymentChainId !== null
          ? `${this.deploymentNetworkName || "unknown"} (chain ID ${this.deploymentChainId})`
          : this.deploymentNetworkName || "another network";

      throw new Error(
        `SupplyChain contract is not deployed on the connected network. The frontend is configured for ${deployedOn}, but your wallet is on chain ID ${this.chainId}.`
      );
    }

    // Try to load compiled ABI, fallback to hardcoded one
    let abi: any = SUPPLY_CHAIN_ABI;
    try {
      const abiModule = await import("./abi.json");
      abi = abiModule.default;
    } catch {
      console.warn("Using fallback ABI");
    }

    this.contract = new ethers.Contract(this.contractAddress, abi, this.signer);
  }

  // ─── Connection State ───

  isConnected(): boolean {
    return this.contract !== null && this.signer !== null;
  }

  isSupportedNetwork(): boolean {
    return SUPPORTED_CHAIN_IDS.includes(this.chainId);
  }

  getChainId(): number {
    return this.chainId;
  }

  getConnectedAddress(): string {
    return this.connectedAddress;
  }

  getNetworkInfo(): { name: string; explorer: string; currency: string } | null {
    return NETWORKS[this.chainId] || null;
  }

  getContractAddress(): string {
    return this.contractAddress;
  }

  getDeploymentNetworkName(): string {
    return this.deploymentNetworkName;
  }

  getDeploymentChainId(): number | null {
    return this.deploymentChainId;
  }

  getExplorerLink(type: "address" | "tx", hash: string): string {
    const network = NETWORKS[this.chainId];
    if (!network || !network.explorer) return "";
    return `${network.explorer}/${type}/${hash}`;
  }

  // ─── MetaMask Event Listeners ───

  onAccountsChanged(callback: (accounts: string[]) => void): void {
    if (window.ethereum) {
      window.ethereum.on("accountsChanged", callback);
    }
  }

  onChainChanged(callback: (chainId: string) => void): void {
    if (window.ethereum) {
      window.ethereum.on("chainChanged", callback);
    }
  }

  // ─── Read Functions ───

  async getBalance(): Promise<string> {
    if (!this.provider || !this.signer) throw new Error("Not connected");
    const balance = await this.provider.getBalance(await this.signer.getAddress());
    return ethers.formatEther(balance);
  }

  async getProductCount(): Promise<number> {
    if (!this.contract) throw new Error("Not connected");
    const count = await this.contract.productCount();
    return Number(count);
  }

  async getProducts(offset: number, limit: number): Promise<any[]> {
    if (!this.contract) throw new Error("Not connected");
    return await this.contract.getProducts(offset, limit);
  }

  async getProduct(id: number): Promise<any> {
    if (!this.contract) throw new Error("Not connected");
    return await this.contract.getProduct(id);
  }

  async getShipmentHistory(id: number): Promise<any[]> {
    if (!this.contract) throw new Error("Not connected");
    return await this.contract.getShipmentHistory(id);
  }

  async getAdmin(): Promise<string> {
    if (!this.contract) throw new Error("Not connected");
    return await this.contract.admin();
  }

  async getRole(address: string): Promise<number> {
    if (!this.contract) throw new Error("Not connected");
    const role = await this.contract.getRole(address);
    return Number(role);
  }

  async getRoleName(address: string): Promise<string> {
    if (!this.contract) throw new Error("Not connected");
    return await this.contract.getRoleName(address);
  }

  // ─── Write Functions ───

  private async getTxOptions(): Promise<any> {
    const options: any = {};
    // Polygon Amoy (80002) requires a higher maxPriorityFeePerGas minimum
    if (this.chainId === 80002) {
      options.maxPriorityFeePerGas = ethers.parseUnits("30", "gwei");
      options.maxFeePerGas = ethers.parseUnits("40", "gwei");
    }
    return options;
  }

  async createProduct(name: string, origin: string): Promise<ethers.ContractTransactionReceipt | null> {
    if (!this.contract) throw new Error("Not connected");
    const txOptions = await this.getTxOptions();
    const tx = await this.contract.createProduct(name, origin, txOptions);
    return await tx.wait();
  }

  async transferProduct(
    productId: number,
    newOwner: string,
    location: string,
    notes: string
  ): Promise<ethers.ContractTransactionReceipt | null> {
    if (!this.contract) throw new Error("Not connected");
    const txOptions = await this.getTxOptions();
    const tx = await this.contract.transferProduct(productId, newOwner, location, notes, txOptions);
    return await tx.wait();
  }

  async updateStatus(
    productId: number,
    status: number,
    location: string,
    notes: string
  ): Promise<ethers.ContractTransactionReceipt | null> {
    if (!this.contract) throw new Error("Not connected");
    const txOptions = await this.getTxOptions();
    const tx = await this.contract.updateStatus(productId, status, location, notes, txOptions);
    return await tx.wait();
  }

  async assignRole(account: string, role: number): Promise<ethers.ContractTransactionReceipt | null> {
    if (!this.contract) throw new Error("Not connected");
    const txOptions = await this.getTxOptions();
    const tx = await this.contract.assignRole(account, role, txOptions);
    return await tx.wait();
  }

  // ─── Utilities ───

  shortenAddress(address: string): string {
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  }

  formatTimestamp(timestamp: bigint | number): string {
    const date = new Date(Number(timestamp) * 1000);
    return date.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }
}
