-- Transaction 1 header: a franchisee orders supplies, the admin reviews and delivers them.
-- Status flow (src/rules.js): Pending -> Approved -> Dispatched -> Delivered. No skipping, no going back.
-- Back end: src/routes/franchisee.js (POST /supply-orders), admin.js (status, packing).

CREATE TABLE SUPPLY_ORDER (
    -- Columns. reviewed_by stays NULL until an admin acts on the order.
    supply_order_id         INT AUTO_INCREMENT PRIMARY KEY,
    branch_id               INT          NOT NULL,
    reviewed_by             INT          NULL,
    date_placed             DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    preferred_delivery_date DATE         NOT NULL,
    supply_order_notes      VARCHAR(255) NULL,
    order_status            VARCHAR(20)  NOT NULL DEFAULT 'Pending',
    -- Delivery date must be at least one day after the order date.
    CONSTRAINT chk_supply_order_status CHECK (order_status IN ('Pending', 'Approved', 'Dispatched', 'Delivered')),
    CONSTRAINT chk_supply_order_date   CHECK (preferred_delivery_date > DATE(date_placed)),
    -- Which branch ordered, and which admin reviewed it.
    CONSTRAINT fk_supply_order_branch FOREIGN KEY (branch_id)
        REFERENCES BRANCH (branch_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_supply_order_admin FOREIGN KEY (reviewed_by)
        REFERENCES USER_ACCOUNT (user_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;
