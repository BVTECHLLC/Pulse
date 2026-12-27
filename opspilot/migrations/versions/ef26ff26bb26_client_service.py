"""Client appointment holds and delivery receipts. Do not change existing rows."""
from alembic import op
import sqlalchemy as sa

revision = 'ef26ff26bb26'
down_revision = 'ee25ff25aa25'
branch_labels = depends_on = None


def upgrade():
    bind = op.get_bind()
    if not sa.inspect(bind).has_table('service_windows'):
        op.create_table('service_windows',
            sa.Column('slot', sa.String(32), primary_key=True),
            sa.Column('client_id', sa.Integer(), sa.ForeignKey('clients.id'), nullable=False),
            sa.Column('invoice_id', sa.Integer(), sa.ForeignKey('invoices.id'), nullable=False, index=True),
            sa.Column('booked_by', sa.Integer(), sa.ForeignKey('users.id')),
            sa.Column('ticket_id', sa.Integer(), sa.ForeignKey('support_tickets.id')),
            sa.Column('confirmed_for', sa.Integer(), unique=True),
            sa.Column('wants_review', sa.Boolean(), nullable=False))
    if not sa.inspect(bind).has_table('service_notices'):
        op.create_table('service_notices',
            sa.Column('key', sa.String(110), primary_key=True),
            sa.Column('kind', sa.String(20), nullable=False),
            sa.Column('client_id', sa.Integer(), sa.ForeignKey('clients.id'), nullable=False),
            sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id'), nullable=False),
            sa.Column('source_id', sa.Integer(), nullable=False),
            sa.Column('state', sa.String(20), nullable=False),
            sa.Column('due', sa.DateTime(timezone=True), nullable=False, index=True),
            sa.Column('changed', sa.DateTime(timezone=True), nullable=False))


def downgrade():
    op.drop_table('service_notices')
    op.drop_table('service_windows')
