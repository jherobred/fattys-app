-- Transaction 2 header: a customer orders for pickup on the website, the admin prepares it.
-- Status flow (src/rules.js): Pending -> Preparing -> Ready -> Completed.
-- Back end: src/routes/public.js (POST /orders), customerOrders.js (list, proof image, status).

CREATE TABLE CUSTOMER_ORDER (
    -- Columns. pickup_time is checked against the branch hours in public.js.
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
    -- Name not blank, PH mobile 09XXXXXXXXX, email optional but valid if given.
    CONSTRAINT chk_co_name    CHECK (TRIM(customer_name) <> ''),
    CONSTRAINT chk_co_contact CHECK (contact_number REGEXP '^09[0-9]{9}$'),
    CONSTRAINT chk_co_email   CHECK (customer_email IS NULL OR customer_email REGEXP '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$'),
    -- Only the two Data Dictionary payment values are allowed.
    CONSTRAINT chk_co_payment CHECK (payment_method IN ('GCash / Maya / QRPh', 'Credit or Debit Card')),
    -- GCash / Maya / QRPh needs a proof image. Card payments must not have one.
    CONSTRAINT chk_co_proof   CHECK (
        (payment_method = 'GCash / Maya / QRPh' AND proof_of_payment_path IS NOT NULL)
        OR (payment_method = 'Credit or Debit Card' AND proof_of_payment_path IS NULL)),
    CONSTRAINT chk_co_status  CHECK (order_status IN ('Pending', 'Preparing', 'Ready', 'Completed')),
    -- The branch the customer picks up from.
    CONSTRAINT fk_co_branch FOREIGN KEY (branch_id)
        REFERENCES BRANCH (branch_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;
