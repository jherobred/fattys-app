-- Transaction 2 lines: one row per menu item inside a customer order.
-- Back end: src/routes/public.js (inserted in the same transaction as the order), customerOrders.js (receipt).

CREATE TABLE CUSTOMER_ORDER_ITEM (
    -- Columns. unit_price comes from MENU_ITEM on the server, never from the browser.
    customer_order_id INT           NOT NULL,
    menu_item_id      INT           NOT NULL,
    quantity          INT           NOT NULL,
    unit_price        DECIMAL(10,2) NOT NULL,
    item_notes        VARCHAR(150)  NULL,
    -- Composite key: each menu item appears once per order.
    PRIMARY KEY (customer_order_id, menu_item_id),
    -- At least 1 of each item, price above zero.
    CONSTRAINT chk_coi_qty   CHECK (quantity >= 1),
    CONSTRAINT chk_coi_price CHECK (unit_price > 0),
    -- RESTRICT: a menu item on past orders cannot be deleted (error 1451).
    CONSTRAINT fk_coi_order FOREIGN KEY (customer_order_id)
        REFERENCES CUSTOMER_ORDER (customer_order_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_coi_item FOREIGN KEY (menu_item_id)
        REFERENCES MENU_ITEM (menu_item_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;
