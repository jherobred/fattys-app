-- The commissary catalog franchisees order from.
-- Back end: src/routes/admin.js (add, edit price, toggle stock, remove), franchisee.js (catalog).

CREATE TABLE SUPPLY_ITEM (
    -- Columns
    supply_item_id     INT AUTO_INCREMENT PRIMARY KEY,
    supply_category_id INT           NOT NULL,
    item_name          VARCHAR(100)  NOT NULL,
    unit               VARCHAR(30)   NOT NULL,
    unit_price         DECIMAL(10,2) NOT NULL,
    is_in_stock        BOOLEAN       NOT NULL DEFAULT TRUE,
    -- Unique non-blank name, price above zero.
    CONSTRAINT uq_supply_item_name  UNIQUE (item_name),
    CONSTRAINT chk_supply_item_name CHECK (TRIM(item_name) <> ''),
    CONSTRAINT chk_supply_item_price CHECK (unit_price > 0),
    -- Every item must sit in an existing category (error 1452 if not).
    CONSTRAINT fk_supply_item_cat FOREIGN KEY (supply_category_id)
        REFERENCES SUPPLY_CATEGORY (supply_category_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;
