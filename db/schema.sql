-- Same 11 tables as the INFOMAN Business Rules, updated to the live Data Dictionary (2026-12-06):
-- supply_order_notes, customer_email, pickup_time, order_notes, item_notes, new payment_method values.
DROP DATABASE IF EXISTS fattys_db;

CREATE DATABASE fattys_db;

USE fattys_db;

CREATE TABLE USER_ACCOUNT (
    user_id        INT AUTO_INCREMENT PRIMARY KEY,
    full_name      VARCHAR(100) NOT NULL,
    email          VARCHAR(100) NOT NULL,
    password_hash  VARCHAR(255) NOT NULL,
    role           VARCHAR(20)  NOT NULL,
    account_status VARCHAR(20)  NOT NULL DEFAULT 'Active',
    created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_user_email      UNIQUE (email),
    CONSTRAINT chk_user_name      CHECK (TRIM(full_name) <> ''),
    CONSTRAINT chk_user_email     CHECK (email REGEXP '^[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,}$'),
    CONSTRAINT chk_user_role      CHECK (role IN ('Admin', 'Franchisee')),
    CONSTRAINT chk_user_status    CHECK (account_status IN ('Active', 'Inactive'))
) ENGINE=InnoDB;

CREATE TABLE BRANCH (
    branch_id     INT AUTO_INCREMENT PRIMARY KEY,
    user_id       INT          NOT NULL,
    branch_name   VARCHAR(100) NOT NULL,
    branch_type   VARCHAR(20)  NOT NULL,
    address       VARCHAR(255) NOT NULL,
    city          VARCHAR(60)  NOT NULL,
    opening_time  TIME         NOT NULL,
    closing_time  TIME         NOT NULL,
    branch_status VARCHAR(20)  NOT NULL DEFAULT 'Active',
    CONSTRAINT uq_branch_user   UNIQUE (user_id),
    CONSTRAINT uq_branch_name   UNIQUE (branch_name),
    CONSTRAINT chk_branch_type  CHECK (branch_type IN ('Store', 'Food Truck')),
    CONSTRAINT chk_branch_hours CHECK (opening_time < closing_time),
    CONSTRAINT chk_branch_status CHECK (branch_status IN ('Active', 'Closed')),
    CONSTRAINT fk_branch_user FOREIGN KEY (user_id)
        REFERENCES USER_ACCOUNT (user_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE SUPPLY_CATEGORY (
    supply_category_id INT AUTO_INCREMENT PRIMARY KEY,
    category_name      VARCHAR(50) NOT NULL,
    CONSTRAINT uq_supply_cat_name  UNIQUE (category_name),
    CONSTRAINT chk_supply_cat_name CHECK (TRIM(category_name) <> '')
) ENGINE=InnoDB;

CREATE TABLE SUPPLY_ITEM (
    supply_item_id     INT AUTO_INCREMENT PRIMARY KEY,
    supply_category_id INT           NOT NULL,
    item_name          VARCHAR(100)  NOT NULL,
    unit               VARCHAR(30)   NOT NULL,
    unit_price         DECIMAL(10,2) NOT NULL,
    is_in_stock        BOOLEAN       NOT NULL DEFAULT TRUE,
    CONSTRAINT uq_supply_item_name  UNIQUE (item_name),
    CONSTRAINT chk_supply_item_name CHECK (TRIM(item_name) <> ''),
    CONSTRAINT chk_supply_item_price CHECK (unit_price > 0),
    CONSTRAINT fk_supply_item_cat FOREIGN KEY (supply_category_id)
        REFERENCES SUPPLY_CATEGORY (supply_category_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE SUPPLY_ORDER (
    supply_order_id         INT AUTO_INCREMENT PRIMARY KEY,
    branch_id               INT          NOT NULL,
    reviewed_by             INT          NULL,
    date_placed             DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    preferred_delivery_date DATE         NOT NULL,
    supply_order_notes      VARCHAR(255) NULL,
    order_status            VARCHAR(20)  NOT NULL DEFAULT 'Pending',
    CONSTRAINT chk_supply_order_status CHECK (order_status IN ('Pending', 'Approved', 'Dispatched', 'Delivered')),
    CONSTRAINT chk_supply_order_date   CHECK (preferred_delivery_date > DATE(date_placed)),
    CONSTRAINT fk_supply_order_branch FOREIGN KEY (branch_id)
        REFERENCES BRANCH (branch_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_supply_order_admin FOREIGN KEY (reviewed_by)
        REFERENCES USER_ACCOUNT (user_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE SUPPLY_ORDER_ITEM (
    supply_order_id INT           NOT NULL,
    supply_item_id  INT           NOT NULL,
    quantity        INT           NOT NULL,
    unit_price      DECIMAL(10,2) NOT NULL,
    is_packed       BOOLEAN       NOT NULL DEFAULT FALSE,
    PRIMARY KEY (supply_order_id, supply_item_id),
    CONSTRAINT chk_soi_qty   CHECK (quantity >= 1),
    CONSTRAINT chk_soi_price CHECK (unit_price > 0),
    CONSTRAINT fk_soi_order FOREIGN KEY (supply_order_id)
        REFERENCES SUPPLY_ORDER (supply_order_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_soi_item FOREIGN KEY (supply_item_id)
        REFERENCES SUPPLY_ITEM (supply_item_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE MENU_CATEGORY (
    menu_category_id INT AUTO_INCREMENT PRIMARY KEY,
    category_name    VARCHAR(50) NOT NULL,
    CONSTRAINT uq_menu_cat_name  UNIQUE (category_name),
    CONSTRAINT chk_menu_cat_name CHECK (TRIM(category_name) <> '')
) ENGINE=InnoDB;

CREATE TABLE MENU_ITEM (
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
    CONSTRAINT uq_menu_item_name  UNIQUE (item_name),
    CONSTRAINT chk_menu_item_name CHECK (TRIM(item_name) <> ''),
    CONSTRAINT chk_menu_item_price CHECK (price > 0),
    CONSTRAINT fk_menu_item_cat FOREIGN KEY (menu_category_id)
        REFERENCES MENU_CATEGORY (menu_category_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE CUSTOMER_ORDER (
    customer_order_id     INT AUTO_INCREMENT PRIMARY KEY,
    branch_id             INT          NOT NULL,
    customer_name         VARCHAR(100) NOT NULL,
    contact_number        CHAR(11)     NOT NULL,
    customer_email        VARCHAR(100) NULL,
    pickup_time           TIME         NOT NULL,
    payment_method        VARCHAR(30)  NOT NULL,
    proof_of_payment_path VARCHAR(255) NULL,
    order_notes           VARCHAR(255) NULL,
    date_placed           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    order_status          VARCHAR(25)  NOT NULL DEFAULT 'Pending',
    CONSTRAINT chk_co_name    CHECK (TRIM(customer_name) <> ''),
    CONSTRAINT chk_co_contact CHECK (contact_number REGEXP '^09[0-9]{9}$'),
    CONSTRAINT chk_co_email   CHECK (customer_email IS NULL OR customer_email REGEXP '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$'),
    CONSTRAINT chk_co_payment CHECK (payment_method IN ('GCash / Maya / QRPh', 'Credit or Debit Card')),
    CONSTRAINT chk_co_proof   CHECK (
        (payment_method = 'GCash / Maya / QRPh' AND proof_of_payment_path IS NOT NULL)
        OR (payment_method = 'Credit or Debit Card' AND proof_of_payment_path IS NULL)),
    CONSTRAINT chk_co_status  CHECK (order_status IN ('Pending', 'Preparing', 'Ready', 'Completed')),
    CONSTRAINT fk_co_branch FOREIGN KEY (branch_id)
        REFERENCES BRANCH (branch_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE CUSTOMER_ORDER_ITEM (
    customer_order_id INT           NOT NULL,
    menu_item_id      INT           NOT NULL,
    quantity          INT           NOT NULL,
    unit_price        DECIMAL(10,2) NOT NULL,
    item_notes        VARCHAR(150)  NULL,
    PRIMARY KEY (customer_order_id, menu_item_id),
    CONSTRAINT chk_coi_qty   CHECK (quantity >= 1),
    CONSTRAINT chk_coi_price CHECK (unit_price > 0),
    CONSTRAINT fk_coi_order FOREIGN KEY (customer_order_id)
        REFERENCES CUSTOMER_ORDER (customer_order_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_coi_item FOREIGN KEY (menu_item_id)
        REFERENCES MENU_ITEM (menu_item_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE FRANCHISE_INQUIRY (
    inquiry_id         INT AUTO_INCREMENT PRIMARY KEY,
    handled_by         INT          NULL,
    applicant_name     VARCHAR(100) NOT NULL,
    email              VARCHAR(100) NOT NULL,
    phone              CHAR(11)     NOT NULL,
    preferred_location VARCHAR(60)  NOT NULL,
    preferred_setup    VARCHAR(20)  NOT NULL,
    message            VARCHAR(500) NULL,
    date_received      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    inquiry_status     VARCHAR(20)  NOT NULL DEFAULT 'New',
    CONSTRAINT chk_inq_name   CHECK (TRIM(applicant_name) <> ''),
    CONSTRAINT chk_inq_email  CHECK (email REGEXP '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$'),
    CONSTRAINT chk_inq_phone  CHECK (phone REGEXP '^09[0-9]{9}$'),
    CONSTRAINT chk_inq_setup  CHECK (preferred_setup IN ('Store', 'Food Truck')),
    CONSTRAINT chk_inq_status CHECK (inquiry_status IN ('New', 'Contacted', 'Under Review', 'Approved', 'Declined')),
    CONSTRAINT fk_inq_admin FOREIGN KEY (handled_by)
        REFERENCES USER_ACCOUNT (user_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;
