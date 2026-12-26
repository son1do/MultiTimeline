import { createPortal } from 'react-dom';
import type { AccountProfile, UnreadCounts } from '../../shared/types';
import { ACCENT_COLORS, getAccountService, SERVICE_META } from '../../shared/types';
import { ServiceGlyph } from './ServiceGlyph';

interface AccountHoverPopoverProps {
  account: AccountProfile;
  unread: UnreadCounts;
  statusLabel: string;
  x: number;
  y: number;
}

export function AccountHoverPopover({
  account,
  unread,
  statusLabel,
  x,
  y,
}: AccountHoverPopoverProps) {
  const service = getAccountService(account);
  const accent = ACCENT_COLORS[account.color] ?? ACCENT_COLORS.cobalt;
  const totalUnread = unread.notifications + unread.dm;
  const clampedTop = Math.min(Math.max(8, y), Math.max(8, window.innerHeight - 108));

  return createPortal(
    <div
      className="account-hover-popover"
      style={{ left: `${x}px`, top: `${clampedTop}px` }}
      role="tooltip"
    >
      <div className="account-hover-popover-top">
        <span className="color-dot" style={{ backgroundColor: accent.hex }} />
        <ServiceGlyph service={service} size={11} />
        <span className="account-hover-popover-name">{account.name}</span>
        <span className="account-hover-popover-service">
          {SERVICE_META[service].label}
        </span>
      </div>
      {account.handle && (
        <div className="account-hover-popover-handle">@{account.handle}</div>
      )}
      <div className="account-hover-popover-meta">
        <span>
          {totalUnread > 0
            ? `未読: 通知 ${unread.notifications} / DM ${unread.dm}`
            : '未読なし'}
        </span>
        <span>{statusLabel}</span>
      </div>
    </div>,
    document.body
  );
}
