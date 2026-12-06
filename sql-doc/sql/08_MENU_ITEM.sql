-- Food sold to customers on the website.
-- Back end: src/routes/public.js (menu cards), admin.js (Public Menu tab: add, edit, toggles, remove).

CREATE TABLE MENU_ITEM (
    -- Columns. The three flags drive the Available, Best Seller and New badges.
    menu_item_id     INT AUTO_INCREMENT PRIMARY KEY,
    menu_category_id INT           NOT NULL,
    item_name        VARCHAR(100)  NOT NULL,
    description      VARCHAR(255)  NULL,
    allergens        VARCHAR(255)  NULL,
    price            DECIMAL(10,2) NOT NULL,
    image_path       VARCHAR(255)  NULL,
    is_available     BOOLEAN       NOT NULL DEFAULT TRUE,
    is_best_seller   BOOLEAN       NOT NULL DEFAULT FALSE,
    is_new           BOOLEAN       NOT NULL DEFAULT FALSE,
    -- Unique non-blank name (error 1062 on duplicates), price above zero.
    CONSTRAINT uq_menu_item_name  UNIQUE (item_name),
    CONSTRAINT chk_menu_item_name CHECK (TRIM(item_name) <> ''),
    CONSTRAINT chk_menu_item_price CHECK (price > 0),
    -- Every item must sit in an existing category (error 1452 if not).
    CONSTRAINT fk_menu_item_cat FOREIGN KEY (menu_category_id)
        REFERENCES MENU_CATEGORY (menu_category_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;
