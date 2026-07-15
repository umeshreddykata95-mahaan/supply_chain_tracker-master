# ChainTrack — Blockchain Supply Chain Tracker

A decentralized supply chain management system built on **Polygon**. Track products from origin to destination with full transparency using smart contracts and an immutable on-chain history.

## Features

- **Product Registration** — Register products on-chain with name and origin
- **Role-Based Updates** — Manufacturer → Distributor → Retailer ownership flow
- **Immutable History Tracking** — Every event in a product's lifecycle is stored on-chain
- **Event-Based Status Updates** — Forward-only status progression: Created → In Transit → Delivered → Verified
- **MetaMask Integration** — Connect your wallet to interact with the dApp
- **Modern Web Frontend** — Dark-themed glassmorphic UI with real-time blockchain data

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Smart Contract | Solidity 0.8.28 |
| Blockchain Dev | Hardhat 3 |
| Platform | **Polygon** (Amoy Testnet / Mainnet) |
| Testing | Mocha + Chai + ethers.js |
| Frontend | TypeScript + Vite |
| Web3 | ethers.js v6 |
| Wallet | MetaMask |

## Project Structure

```
sample/
├── contracts/
│   └── SupplyChain.sol        # Core smart contract
├── test/
│   └── SupplyChain.ts         # Integration tests (14 tests)
├── scripts/
│   └── deploy.ts              # Deploy script (Polygon + localhost)
├── frontend/
│   ├── index.html             # App shell
│   ├── vite.config.ts         # Vite configuration
│   └── src/
│       ├── main.ts            # App entry — wallet connection + events
│       ├── contract.ts        # ContractService — MetaMask + blockchain
│       ├── ui.ts              # UI class — rendering, toasts, modals
│       ├── style.css          # Full design system (1100+ lines)
│       ├── deployment.json    # Auto-generated — deployed contract address
│       └── abi.json           # Auto-generated — contract ABI
├── .env.example               # Environment variable template
├── hardhat.config.ts          # Hardhat 3 config (Polygon networks)
└── package.json
```

## Quick Start

### Prerequisites

- [Node.js](https://nodejs.org/) v18+
- [MetaMask](https://metamask.io/) browser extension
- Test MATIC tokens (for Polygon Amoy testnet)

### 1. Install Dependencies

```bash
cd sample
npm install
cd frontend && npm install && cd ..
```

### 2. Compile the Smart Contract

```bash
npm run compile
```

### 3. Run Tests (Local)

```bash
npm run test
```

### 4. Configure Environment

```bash
cp .env.example .env
```

Edit `.env` and add your private key:
```
PRIVATE_KEY=your_private_key_here_without_0x
```

### 5. Get Test MATIC

1. Go to [Polygon Faucet](https://faucet.polygon.technology/)
2. Select **Amoy Testnet**
3. Paste your wallet address
4. Request test MATIC tokens

### 6. Deploy to Polygon Amoy Testnet

```bash
npm run deploy:amoy
```

The script will:
- Deploy the `SupplyChain` contract to Polygon Amoy
- Print the contract address and Polygonscan link
- Assign the deployer as Admin + Manufacturer
- Save deployment info to `frontend/src/deployment.json`

### 7. Start the Frontend

```bash
npm run frontend
```

Opens the app at `http://localhost:5173`.

### 8. Connect MetaMask

1. Open the app in your browser
2. Click **"Connect Wallet"**
3. Approve the MetaMask connection
4. If prompted, approve adding/switching to Polygon Amoy network

## Local Development (Optional)

You can also run everything locally with Hardhat:

```bash
# Terminal 1: Start local blockchain
npm run node

# Terminal 2: Deploy locally
npm run deploy

# Terminal 3: Start frontend
npm run frontend
```

Connect MetaMask to `localhost:8545` (Chain ID: 31337) for local testing.

## Smart Contract API

### Write Functions

| Function | Description |
|----------|-------------|
| `createProduct(name, origin)` | Register a new product (Manufacturer only) |
| `transferProduct(productId, newOwner, location, notes)` | Transfer ownership (role-based chain) |
| `updateStatus(productId, status, location, notes)` | Update product status (forward-only) |
| `assignRole(account, role)` | Assign a role to an address (Admin only) |

### Read Functions

| Function | Description |
|----------|-------------|
| `getProduct(productId)` | Get full product details |
| `getShipmentHistory(productId)` | Get shipment timeline |
| `getProducts(offset, limit)` | Paginated product list |
| `productCount()` | Total number of products |
| `getRole(account)` | Get role of an address |
| `getRoleName(account)` | Get role name as string |

### Events

- `ProductCreated` — Emitted when a product is registered
- `ProductTransferred` — Emitted on ownership transfer
- `StatusUpdated` — Emitted on status change
- `RoleAssigned` — Emitted when a role is assigned

### Roles

| Role | Value | Permissions |
|------|-------|-------------|
| None | 0 | No permissions |
| Manufacturer | 1 | Create products, transfer to Distributor |
| Distributor | 2 | Receive from Manufacturer, transfer to Retailer |
| Retailer | 3 | Receive from Distributor, verify products |

## Network Configuration

| Network | Chain ID | RPC URL | Explorer |
|---------|----------|---------|----------|
| Polygon Amoy (Testnet) | 80002 | https://rpc-amoy.polygon.technology | https://amoy.polygonscan.com |
| Polygon Mainnet | 137 | https://polygon-rpc.com | https://polygonscan.com |
| Localhost (Hardhat) | 31337 | http://127.0.0.1:8545 | — |

## NPM Scripts

| Script | Description |
|--------|-------------|
| `npm run compile` | Compile the smart contract |
| `npm run test` | Run all tests on local node |
| `npm run node` | Start local Hardhat node |
| `npm run deploy` | Deploy to localhost |
| `npm run deploy:amoy` | Deploy to Polygon Amoy testnet |
| `npm run deploy:mainnet` | Deploy to Polygon mainnet |
| `npm run frontend` | Start the frontend dev server |

## License

MIT
