from sqlalchemy import Column, Integer, String, Float, DateTime, func
from database import Base


class Customer(Base):
    __tablename__ = "customers"

    id = Column(Integer, primary_key=True, index=True)
    customer_number = Column(String(50), unique=True, index=True)
    limit_balance = Column(Float, nullable=False)
    sex = Column(Integer, nullable=False)           # 1=male, 2=female
    education = Column(Integer, nullable=False)     # 1=grad, 2=univ, 3=hs, 4=other
    marriage = Column(Integer, nullable=False)      # 1=married, 2=single, 3=other
    age = Column(Integer, nullable=False)
    avg_repayment_status = Column(Float, nullable=False)
    avg_payment_amount = Column(Float, nullable=False)
    avg_bill_amount = Column(Float, nullable=False)
    # Cached prediction data
    risk_score = Column(Float, nullable=True)
    risk_level = Column(String(20), nullable=True)   # LOW/MEDIUM/HIGH
    predicted_default = Column(Integer, nullable=True)  # 0 or 1
    last_prediction_date = Column(DateTime, nullable=True)
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())
