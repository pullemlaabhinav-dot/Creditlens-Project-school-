-- ============================================================
-- CreditLens MySQL Database Schema
-- Run this file against your MySQL instance: creditlens
-- ============================================================

CREATE DATABASE IF NOT EXISTS creditlens
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE creditlens;

-- Users table
CREATE TABLE IF NOT EXISTS users (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    name          VARCHAR(100)  NOT NULL,
    email         VARCHAR(255)  NOT NULL UNIQUE,
    password_hash VARCHAR(255)  NOT NULL,
    created_at    DATETIME      DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Customers table
CREATE TABLE IF NOT EXISTS customers (
    id                   INT AUTO_INCREMENT PRIMARY KEY,
    customer_number      VARCHAR(50)   NOT NULL UNIQUE,
    limit_balance        DOUBLE        NOT NULL,
    sex                  TINYINT       NOT NULL COMMENT '1=Male, 2=Female',
    education            TINYINT       NOT NULL COMMENT '1=Grad, 2=Uni, 3=HS, 4=Other',
    marriage             TINYINT       NOT NULL COMMENT '1=Married, 2=Single, 3=Other',
    age                  TINYINT       NOT NULL,
    avg_repayment_status DOUBLE        NOT NULL,
    avg_payment_amount   DOUBLE        NOT NULL,
    avg_bill_amount      DOUBLE        NOT NULL,
    risk_score           DOUBLE,
    risk_level           VARCHAR(20)   COMMENT 'LOW, MEDIUM, HIGH',
    predicted_default    TINYINT       COMMENT '0 or 1',
    last_prediction_date DATETIME,
    created_at           DATETIME      DEFAULT CURRENT_TIMESTAMP,
    updated_at           DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_customer_number (customer_number),
    INDEX idx_risk_level (risk_level)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Predictions table
CREATE TABLE IF NOT EXISTS predictions (
    id                INT AUTO_INCREMENT PRIMARY KEY,
    customer_id       INT           REFERENCES customers(id) ON DELETE SET NULL,
    user_id           INT           REFERENCES users(id) ON DELETE SET NULL,
    model_name        VARCHAR(100)  NOT NULL,
    probability       DOUBLE        NOT NULL,
    risk_score        DOUBLE        NOT NULL,
    risk_level        VARCHAR(20)   NOT NULL,
    predicted_default TINYINT       NOT NULL,
    threshold         DOUBLE        NOT NULL,
    created_at        DATETIME      DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_customer_id (customer_id),
    INDEX idx_created_at (created_at),
    INDEX idx_risk_level (risk_level)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Model metrics table
CREATE TABLE IF NOT EXISTS model_metrics (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    model_name    VARCHAR(100)  NOT NULL UNIQUE,
    accuracy      DOUBLE        NOT NULL,
    `precision`   DOUBLE        NOT NULL,
    recall        DOUBLE        NOT NULL,
    f1_score      DOUBLE        NOT NULL,
    roc_auc       DOUBLE        NOT NULL,
    pr_auc        DOUBLE        NOT NULL,
    business_cost DOUBLE        NOT NULL,
    training_time DOUBLE        NOT NULL,
    created_at    DATETIME      DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Cost matrix configurations
CREATE TABLE IF NOT EXISTS cost_matrix (
    id                   INT AUTO_INCREMENT PRIMARY KEY,
    false_positive_cost  DOUBLE  NOT NULL DEFAULT 100.0,
    false_negative_cost  DOUBLE  NOT NULL DEFAULT 500.0,
    true_positive_cost   DOUBLE  NOT NULL DEFAULT 0.0,
    true_negative_cost   DOUBLE  NOT NULL DEFAULT 0.0,
    threshold            DOUBLE  NOT NULL DEFAULT 0.21,
    updated_at           DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Training runs log
CREATE TABLE IF NOT EXISTS training_runs (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    model_name    VARCHAR(100)  NOT NULL,
    dataset_name  VARCHAR(255)  NOT NULL,
    accuracy      DOUBLE,
    `precision`   DOUBLE,
    recall        DOUBLE,
    f1_score      DOUBLE,
    roc_auc       DOUBLE,
    business_cost DOUBLE,
    training_date DATETIME      DEFAULT CURRENT_TIMESTAMP,
    status        VARCHAR(50)   DEFAULT 'pending'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Seed default cost matrix
INSERT INTO cost_matrix (false_positive_cost, false_negative_cost, true_positive_cost, true_negative_cost, threshold)
VALUES (100.0, 500.0, 0.0, 0.0, 0.21)
ON DUPLICATE KEY UPDATE threshold = threshold;
