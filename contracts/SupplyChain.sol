// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/**
 * @title SupplyChain
 * @dev A blockchain-based supply chain tracker with role-based access control.
 *      Tracks products from creation through the supply chain:
 *      Manufacturer → Distributor → Retailer (with verification).
 */
contract SupplyChain {

    // ──────────────────────────────────────────────
    //  Enums
    // ──────────────────────────────────────────────

    enum Status {
        Created,    // 0 — product registered by manufacturer
        InTransit,  // 1 — product is being shipped
        Delivered,  // 2 — product has arrived
        Verified    // 3 — product verified by recipient
    }

    enum Role {
        None,           // 0 — no role assigned
        Manufacturer,   // 1 — can create products, start the chain
        Distributor,    // 2 — receives from manufacturer, ships to retailer
        Retailer        // 3 — final recipient, can verify
    }

    // ──────────────────────────────────────────────
    //  Structs
    // ──────────────────────────────────────────────

    struct Product {
        uint256 id;
        string  name;
        string  origin;
        address currentOwner;
        uint256 createdAt;
        Status  status;
    }

    struct ShipmentEvent {
        uint256 timestamp;
        string  location;
        address handler;
        Status  status;
        string  notes;
    }

    // ──────────────────────────────────────────────
    //  State
    // ──────────────────────────────────────────────

    address public admin;
    uint256 public productCount;

    /// @dev address => Role
    mapping(address => Role) public roles;

    /// @dev productId => Product
    mapping(uint256 => Product) public products;

    /// @dev productId => array of shipment events
    mapping(uint256 => ShipmentEvent[]) private shipmentHistory;

    // ──────────────────────────────────────────────
    //  Events
    // ──────────────────────────────────────────────

    event RoleAssigned(
        address indexed account,
        Role    role
    );

    event ProductCreated(
        uint256 indexed productId,
        string  name,
        string  origin,
        address indexed owner,
        uint256 timestamp
    );

    event ProductTransferred(
        uint256 indexed productId,
        address indexed previousOwner,
        address indexed newOwner,
        string  location,
        uint256 timestamp
    );

    event StatusUpdated(
        uint256 indexed productId,
        Status  previousStatus,
        Status  newStatus,
        string  location,
        uint256 timestamp
    );

    // ──────────────────────────────────────────────
    //  Modifiers
    // ──────────────────────────────────────────────

    modifier onlyAdmin() {
        require(msg.sender == admin, "SupplyChain: caller is not the admin");
        _;
    }

    modifier onlyRole(Role _role) {
        require(
            roles[msg.sender] == _role,
            "SupplyChain: caller does not have the required role"
        );
        _;
    }

    modifier onlyOwnerOf(uint256 _productId) {
        require(
            products[_productId].currentOwner == msg.sender,
            "SupplyChain: caller is not the product owner"
        );
        _;
    }

    modifier productExists(uint256 _productId) {
        require(
            _productId > 0 && _productId <= productCount,
            "SupplyChain: product does not exist"
        );
        _;
    }

    // ──────────────────────────────────────────────
    //  Constructor
    // ──────────────────────────────────────────────

    constructor() {
        admin = msg.sender;
    }

    // ──────────────────────────────────────────────
    //  Admin Functions
    // ──────────────────────────────────────────────

    /**
     * @notice Assign a role to an address (admin only).
     * @param _account The address to assign a role to
     * @param _role    The role to assign
     */
    function assignRole(address _account, Role _role) external onlyAdmin {
        require(_account != address(0), "SupplyChain: zero address");
        roles[_account] = _role;
        emit RoleAssigned(_account, _role);
    }

    // ──────────────────────────────────────────────
    //  Core Functions
    // ──────────────────────────────────────────────

    /**
     * @notice Register a new product on the blockchain.
     *         Only addresses with the Manufacturer role can create products.
     * @param _name   Human-readable product name
     * @param _origin Place of manufacture / origin
     * @return id     The newly assigned product ID
     */
    function createProduct(
        string calldata _name,
        string calldata _origin
    ) external onlyRole(Role.Manufacturer) returns (uint256 id) {
        productCount++;
        id = productCount;

        products[id] = Product({
            id:           id,
            name:         _name,
            origin:       _origin,
            currentOwner: msg.sender,
            createdAt:    block.timestamp,
            status:       Status.Created
        });

        // Record the creation as the first shipment event
        shipmentHistory[id].push(ShipmentEvent({
            timestamp: block.timestamp,
            location:  _origin,
            handler:   msg.sender,
            status:    Status.Created,
            notes:     "Product created and registered on-chain"
        }));

        emit ProductCreated(id, _name, _origin, msg.sender, block.timestamp);
    }

    /**
     * @notice Transfer product ownership to a new address.
     *         Enforces role-based chain: Manufacturer → Distributor → Retailer.
     * @param _productId Product to transfer
     * @param _newOwner  Recipient address (must have the next role in the chain)
     * @param _location  Current location at time of transfer
     * @param _notes     Optional notes about the transfer
     */
    function transferProduct(
        uint256 _productId,
        address _newOwner,
        string calldata _location,
        string calldata _notes
    ) external productExists(_productId) onlyOwnerOf(_productId) {
        require(_newOwner != address(0), "SupplyChain: transfer to zero address");
        require(_newOwner != msg.sender, "SupplyChain: cannot transfer to self");

        // Enforce role chain: Manufacturer → Distributor → Retailer
        Role senderRole = roles[msg.sender];
        Role recipientRole = roles[_newOwner];

        if (senderRole == Role.Manufacturer) {
            require(
                recipientRole == Role.Distributor,
                "SupplyChain: manufacturer can only transfer to distributor"
            );
        } else if (senderRole == Role.Distributor) {
            require(
                recipientRole == Role.Retailer,
                "SupplyChain: distributor can only transfer to retailer"
            );
        } else {
            revert("SupplyChain: sender role cannot transfer");
        }

        address previousOwner = products[_productId].currentOwner;
        products[_productId].currentOwner = _newOwner;
        products[_productId].status = Status.InTransit;

        shipmentHistory[_productId].push(ShipmentEvent({
            timestamp: block.timestamp,
            location:  _location,
            handler:   msg.sender,
            status:    Status.InTransit,
            notes:     _notes
        }));

        emit ProductTransferred(
            _productId,
            previousOwner,
            _newOwner,
            _location,
            block.timestamp
        );
    }

    /**
     * @notice Update the status of a product.
     * @param _productId Product to update
     * @param _status    New status (must be forward-only progression)
     * @param _location  Current location
     * @param _notes     Optional notes
     */
    function updateStatus(
        uint256 _productId,
        Status  _status,
        string calldata _location,
        string calldata _notes
    ) external productExists(_productId) onlyOwnerOf(_productId) {
        Status current = products[_productId].status;
        require(
            uint8(_status) > uint8(current),
            "SupplyChain: status can only move forward"
        );

        products[_productId].status = _status;

        shipmentHistory[_productId].push(ShipmentEvent({
            timestamp: block.timestamp,
            location:  _location,
            handler:   msg.sender,
            status:    _status,
            notes:     _notes
        }));

        emit StatusUpdated(
            _productId,
            current,
            _status,
            _location,
            block.timestamp
        );
    }

    // ──────────────────────────────────────────────
    //  View Functions
    // ──────────────────────────────────────────────

    /**
     * @notice Get the full details of a product.
     */
    function getProduct(uint256 _productId)
        external
        view
        productExists(_productId)
        returns (Product memory)
    {
        return products[_productId];
    }

    /**
     * @notice Get the complete shipment history for a product.
     */
    function getShipmentHistory(uint256 _productId)
        external
        view
        productExists(_productId)
        returns (ShipmentEvent[] memory)
    {
        return shipmentHistory[_productId];
    }

    /**
     * @notice Get a paginated list of products.
     * @param _offset Starting product ID (1-based)
     * @param _limit  Max number of products to return
     */
    function getProducts(uint256 _offset, uint256 _limit)
        external
        view
        returns (Product[] memory)
    {
        if (_offset == 0) _offset = 1;
        if (_offset > productCount) {
            return new Product[](0);
        }

        uint256 end = _offset + _limit;
        if (end > productCount + 1) {
            end = productCount + 1;
        }
        uint256 size = end - _offset;

        Product[] memory result = new Product[](size);
        for (uint256 i = 0; i < size; i++) {
            result[i] = products[_offset + i];
        }
        return result;
    }

    /**
     * @notice Get the role of an address.
     */
    function getRole(address _account) external view returns (Role) {
        return roles[_account];
    }

    /**
     * @notice Get role name as a string.
     */
    function getRoleName(address _account) external view returns (string memory) {
        Role r = roles[_account];
        if (r == Role.Manufacturer) return "Manufacturer";
        if (r == Role.Distributor) return "Distributor";
        if (r == Role.Retailer) return "Retailer";
        return "None";
    }
}
