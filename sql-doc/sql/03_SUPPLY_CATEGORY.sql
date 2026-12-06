-- Groups for commissary supplies (e.g. Meat, Bread, Sauces, Packaging).
-- Back end: src/routes/admin.js and franchisee.js (category chips on Order Supplies).

CREATE TABLE SUPPLY_CATEGORY (
    -- Columns
    supply_category_id INT AUTO_INCREMENT PRIMARY KEY,
    category_name      VARCHAR(50) NOT NULL,
    -- Names are unique and cannot be blank.
    CONSTRAINT uq_supply_cat_name  UNIQUE (category_name),
    CONSTRAINT chk_supply_cat_name CHECK (TRIM(category_name) <> '')
) ENGINE=InnoDB;
