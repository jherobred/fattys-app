-- People who want to open a franchise. Submitted through the team's Google Form, managed by the admin.
-- Status flow (src/rules.js): New -> Contacted -> Under Review -> Approved or Declined.
-- Back end: src/routes/admin.js (GET /inquiries, PUT /inquiries/:id/status).

CREATE TABLE FRANCHISE_INQUIRY (
    -- Columns. handled_by stays NULL until an admin takes the inquiry.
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
    -- Name not blank, valid email, PH mobile 09XXXXXXXXX.
    CONSTRAINT chk_inq_name   CHECK (TRIM(applicant_name) <> ''),
    CONSTRAINT chk_inq_email  CHECK (email REGEXP '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$'),
    CONSTRAINT chk_inq_phone  CHECK (phone REGEXP '^09[0-9]{9}$'),
    -- Allowed setup and status values.
    CONSTRAINT chk_inq_setup  CHECK (preferred_setup IN ('Store', 'Food Truck')),
    CONSTRAINT chk_inq_status CHECK (inquiry_status IN ('New', 'Contacted', 'Under Review', 'Approved', 'Declined')),
    -- The admin handling the inquiry.
    CONSTRAINT fk_inq_admin FOREIGN KEY (handled_by)
        REFERENCES USER_ACCOUNT (user_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;
