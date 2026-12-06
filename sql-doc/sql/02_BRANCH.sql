-- A Store or Food Truck. Each branch belongs to exactly one Franchisee account (1:1 with USER_ACCOUNT).
-- Back end: src/routes/public.js (branch list for Order Now), admin.js (create/close branches), auth.js (login loads branch_id).

CREATE TABLE BRANCH (
    -- Columns
    branch_id     INT AUTO_INCREMENT PRIMARY KEY,
    user_id       INT          NOT NULL,
    branch_name   VARCHAR(100) NOT NULL,
    branch_type   VARCHAR(20)  NOT NULL,
    address       VARCHAR(255) NOT NULL,
    city          VARCHAR(60)  NOT NULL,
    opening_time  TIME         NOT NULL,
    closing_time  TIME         NOT NULL,
    branch_status VARCHAR(20)  NOT NULL DEFAULT 'Active',
    -- UNIQUE user_id makes the link one-to-one: one franchisee, one branch.
    CONSTRAINT uq_branch_user   UNIQUE (user_id),
    CONSTRAINT uq_branch_name   UNIQUE (branch_name),
    CONSTRAINT chk_branch_type  CHECK (branch_type IN ('Store', 'Food Truck')),
    -- Opening time must be before closing time (MySQL error 3819 if not).
    CONSTRAINT chk_branch_hours CHECK (opening_time < closing_time),
    CONSTRAINT chk_branch_status CHECK (branch_status IN ('Active', 'Closed')),
    -- The owner account. RESTRICT: an account with a branch cannot be deleted.
    CONSTRAINT fk_branch_user FOREIGN KEY (user_id)
        REFERENCES USER_ACCOUNT (user_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;
