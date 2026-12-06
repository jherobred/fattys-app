-- Transaction 1 lines: one row per supply item inside a supply order.
-- Back end: src/routes/franchisee.js (insert with the order), admin.js (is_packed toggle on the packing slip).

CREATE TABLE SUPPLY_ORDER_ITEM (
    -- Columns. unit_price is copied from SUPPLY_ITEM when ordered, so later price edits do not change old orders.
    supply_order_id INT           NOT NULL,
    supply_item_id  INT           NOT NULL,
    quantity        INT           NOT NULL,
    unit_price      DECIMAL(10,2) NOT NULL,
    is_packed       BOOLEAN       NOT NULL DEFAULT FALSE,
    -- Composite key: the same item appears once per order (duplicate cart lines are merged first in rules.js).
    PRIMARY KEY (supply_order_id, supply_item_id),
    -- At least 1 of each item, price above zero.
    CONSTRAINT chk_soi_qty   CHECK (quantity >= 1),
    CONSTRAINT chk_soi_price CHECK (unit_price > 0),
    -- RESTRICT: an item that appears on past orders cannot be deleted (error 1451).
    CONSTRAINT fk_soi_order FOREIGN KEY (supply_order_id)
        REFERENCES SUPPLY_ORDER (supply_order_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_soi_item FOREIGN KEY (supply_item_id)
        REFERENCES SUPPLY_ITEM (supply_item_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;
