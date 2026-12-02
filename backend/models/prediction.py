from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey, func
from database import Base


class Prediction(Base):
    __tablename__ = "predictions"

    id = Column(Integer, primary_key=True, index=True)
    customer_id = Column(Integer, ForeignKey("customers.id"), nullable=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    model_name = Column(String(100), nullable=False)
    probability = Column(Float, nullable=False)
    risk_score = Column(Float, nullable=False)
    risk_level = Column(String(20), nullable=False)
    predicted_default = Column(Integer, nullable=False)
    threshold = Column(Float, nullable=False)
    created_at = Column(DateTime, server_default=func.now())


class CostMatrix(Base):
    __tablename__ = "cost_matrix"

    id = Column(Integer, primary_key=True, index=True)
    false_positive_cost = Column(Float, nullable=False, default=100.0)
    false_negative_cost = Column(Float, nullable=False, default=500.0)
    true_positive_cost = Column(Float, nullable=False, default=0.0)
    true_negative_cost = Column(Float, nullable=False, default=0.0)
    threshold = Column(Float, nullable=False, default=0.5)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())
