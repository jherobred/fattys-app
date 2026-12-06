-- Login accounts for Admins and Franchisees. Passwords are stored hashed (scrypt), never plain text.
-- Back end: src/routes/auth.js (login), src/routes/admin.js (create account, reset password, close/reactivate).

CREATE TABLE USER_ACCOUNT (
    -- Columns
    user_id        INT AUTO_INCREMENT PRIMARY KEY,
    full_name      VARCHAR(100) NOT NULL,
    email          VARCHAR(100) NOT NULL,
    password_hash  VARCHAR(255) NOT NULL,
    role           VARCHAR(20)  NOT NULL,
    account_status VARCHAR(20)  NOT NULL DEFAULT 'Active',
    created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- One account per email address.
    CONSTRAINT uq_user_email      UNIQUE (email),
    -- Name cannot be blank, email must be lowercase name@domain.tld.
    CONSTRAINT chk_user_name      CHECK (TRIM(full_name) <> ''),
    CONSTRAINT chk_user_email     CHECK (email REGEXP '^[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,}$'),
    -- Only two roles exist. Inactive accounts cannot log in.
    CONSTRAINT chk_user_role      CHECK (role IN ('Admin', 'Franchisee')),
    CONSTRAINT chk_user_status    CHECK (account_status IN ('Active', 'Inactive'))
) ENGINE=InnoDB;
