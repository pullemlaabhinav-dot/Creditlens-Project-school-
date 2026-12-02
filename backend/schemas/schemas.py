from pydantic import BaseModel, EmailStr, field_validator
from typing import Optional
from datetime import datetime


class UserCreate(BaseModel):
    name: str
    email: EmailStr
    password: str

    @field_validator("password")
    @classmethod
    def password_min_length(cls, v):
        if len(v) < 6:
            raise ValueError("Password must be at least 6 characters")
        return v

    @field_validator("name")
    @classmethod
    def name_not_empty(cls, v):
        if not v.strip():
            raise ValueError("Name cannot be empty")
        return v.strip()


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: int
    name: str
    email: str
    created_at: datetime

    model_config = {"from_attributes": True}


class Token(BaseModel):
    access_token: str
    token_type: str
    user: UserOut


class CustomerCreate(BaseModel):
    limit_balance: float
    sex: int
    education: int
    marriage: int
    age: int
    avg_repayment_status: float
    avg_payment_amount: float
    avg_bill_amount: float

    @field_validator("sex")
    @classmethod
    def valid_sex(cls, v):
        if v not in [1, 2]:
            raise ValueError("Sex must be 1 (male) or 2 (female)")
        return v

    @field_validator("education")
    @classmethod
    def valid_education(cls, v):
        if v not in [1, 2, 3, 4]:
            raise ValueError("Education must be 1-4")
        return v

    @field_validator("marriage")
    @classmethod
    def valid_marriage(cls, v):
        if v not in [1, 2, 3]:
            raise ValueError("Marriage must be 1-3")
        return v

    @field_validator("age")
    @classmethod
    def valid_age(cls, v):
        if v < 18 or v > 120:
            raise ValueError("Age must be between 18 and 120")
        return v


class CustomerUpdate(CustomerCreate):
    pass


class CustomerOut(BaseModel):
    id: int
    customer_number: str
    limit_balance: float
    sex: int
    education: int
    marriage: int
    age: int
    avg_repayment_status: float
    avg_payment_amount: float
    avg_bill_amount: float
    risk_score: Optional[float] = None
    risk_level: Optional[str] = None
    predicted_default: Optional[int] = None
    last_prediction_date: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class PredictionInput(BaseModel):
    limit_balance: float
    sex: int
    education: int
    marriage: int
    age: int
    avg_repayment_status: float
    avg_payment_amount: float
    avg_bill_amount: float
    customer_id: Optional[int] = None
    threshold: Optional[float] = None


class PredictionOut(BaseModel):
    id: int
    customer_id: Optional[int]
    model_name: str
    probability: float
    risk_score: float
    risk_level: str
    predicted_default: int
    threshold: float
    created_at: datetime

    model_config = {"from_attributes": True}


class CostMatrixInput(BaseModel):
    false_positive_cost: float = 100.0
    false_negative_cost: float = 500.0
    true_positive_cost: float = 0.0
    true_negative_cost: float = 0.0
    threshold: Optional[float] = None
