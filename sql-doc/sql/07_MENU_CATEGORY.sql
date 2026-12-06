-- Groups for the public menu (the category rail on the Menu page).
-- Back end: src/routes/public.js (GET /menu), admin.js (menu category list).

CREATE TABLE MENU_CATEGORY (
    -- Columns
    menu_category_id INT AUTO_INCREMENT PRIMARY KEY,
    category_name    VARCHAR(50) NOT NULL,
    -- Names are unique and cannot be blank.
    CONSTRAINT uq_menu_cat_name  UNIQUE (category_name),
    CONSTRAINT chk_menu_cat_name CHECK (TRIM(category_name) <> '')
) ENGINE=InnoDB;
