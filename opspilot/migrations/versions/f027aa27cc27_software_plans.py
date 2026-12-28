"""Opt-in client software plans and verified device ownership. Empty by default."""
from alembic import op
import sqlalchemy as sa

revision = "f027aa27cc27"
down_revision = "ef26ff26bb26"
branch_labels = depends_on = None


def upgrade():
    inspector = sa.inspect(op.get_bind())
    if not inspector.has_table("software_plans"):
        op.create_table("software_plans",
            sa.Column("client_id", sa.Integer(), sa.ForeignKey("clients.id"), primary_key=True),
            sa.Column("packages", sa.JSON(), nullable=False),
            sa.Column("admin_packages", sa.JSON(), nullable=False),
            sa.Column("microsoft365", sa.Boolean(), nullable=False),
            sa.Column("company_portal", sa.Boolean(), nullable=False),
            sa.Column("approved_by", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("approved_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("revision", sa.Integer(), nullable=False))
    if not inspector.has_table("software_devices"):
        op.create_table("software_devices",
            sa.Column("device_id", sa.Integer(), sa.ForeignKey("devices.id", ondelete="CASCADE"), primary_key=True),
            sa.Column("client_id", sa.Integer(), sa.ForeignKey("clients.id"), nullable=False, index=True),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("approved_by", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("assigned_at", sa.DateTime(timezone=True), nullable=False))


def downgrade():
    op.drop_table("software_devices")
    op.drop_table("software_plans")
