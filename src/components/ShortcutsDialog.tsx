import { ModalDialog } from './ModalDialog';

interface ShortcutsDialogProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUT_ITEMS: Array<{ keys: string[]; label: string }> = [
  { keys: ['Ctrl', 'R'], label: '全カラムを再読み込み' },
  { keys: ['Ctrl', '1〜9'], label: '指定番号のカラムへフォーカス＆スクロール' },
  { keys: ['Ctrl', 'Shift', 'L'], label: 'フォーカス中カラムの閲覧専用ロックを切替' },
  { keys: ['Ctrl', 'Shift', 'T'], label: '全カラムを先頭へスクロール' },
  { keys: ['Ctrl', 'Shift', 'P'], label: 'クイックポスト / クロスポストを開く' },
  { keys: ['Ctrl', 'Shift', 'N'], label: '通知履歴ドロワー（統合インボックス）を開閉' },
  { keys: ['Ctrl', 'K'], label: 'クロスサービス一括検索を開く' },
  { keys: ['Ctrl', 'F'], label: 'フォーカス中カラム内をテキスト検索' },
  { keys: ['Ctrl', 'N'], label: 'カラム追加ダイアログを開く' },
  { keys: ['Ctrl', 'ホイール'], label: 'カラムのズーム倍率を変更（75%〜130%）' },
  { keys: ['Ctrl', '/'], label: 'このショートカット一覧を表示' },
  { keys: ['Shift', 'ドラッグ'], label: 'カラム幅を 40px 刻みで強制スナップ' },
  { keys: ['Alt', 'ドラッグ'], label: 'カラム幅のスナップを無効にして 1px 調整' },
];

export function ShortcutsDialog({ open, onClose }: ShortcutsDialogProps) {
  return (
    <ModalDialog open={open} title="キーボードショートカット" onClose={onClose}>
      <div className="modal-body">
        <div className="shortcut-list">
          {SHORTCUT_ITEMS.map((item) => (
            <div key={item.label} className="shortcut-row">
              <span className="shortcut-label">{item.label}</span>
              <span className="shortcut-keys">
                {item.keys.map((key, idx) => (
                  <span key={`${item.label}-${key}`} className="shortcut-key-wrap">
                    {idx > 0 && <span className="shortcut-plus">+</span>}
                    <kbd className="kbd-chip">{key}</kbd>
                  </span>
                ))}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="modal-footer">
        <button type="button" className="btn" onClick={onClose}>
          閉じる
        </button>
      </div>
    </ModalDialog>
  );
}
