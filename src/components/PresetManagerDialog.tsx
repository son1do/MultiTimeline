import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { WorkspacePreset } from '../../shared/types';

interface PresetManagerDialogProps {
  open: boolean;
  presets: WorkspacePreset[];
  activePresetId: string;
  onClose: () => void;
  onSelectPreset: (presetId: string) => void;
  onCreatePreset: (payload: { name: string; copyCurrent: boolean }) => void;
  onRenamePreset: (presetId: string, nextName: string) => void;
  onDuplicatePreset: (presetId: string) => void;
  onDeletePreset: (presetId: string) => void;
}

export function PresetManagerDialog({
  open,
  presets,
  activePresetId,
  onClose,
  onSelectPreset,
  onCreatePreset,
  onRenamePreset,
  onDuplicatePreset,
  onDeletePreset,
}: PresetManagerDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [newName, setNewName] = useState('');
  const [copyCurrent, setCopyCurrent] = useState(true);
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open) {
      setNewName('');
      setCopyCurrent(true);
      setEditingPresetId(null);
      setEditingName('');
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleBackdropClick = (event: React.MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current) {
      onClose();
    }
  };

  const handleCreateSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      return;
    }
    onCreatePreset({ name: trimmed, copyCurrent });
    setNewName('');
  };

  const handleConfirmRename = (presetId: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      return;
    }
    onRenamePreset(presetId, trimmed);
    setEditingPresetId(null);
    setEditingName('');
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
    >
      <div className="modal-header">
        <h2 className="modal-title">ワークスペース（プリセット）管理</h2>
        <button
          type="button"
          className="icon-btn"
          onClick={onClose}
          aria-label="閉じる"
        >
          <X size={15} strokeWidth={1.75} />
        </button>
      </div>

      <div className="modal-body">
        <section className="pref-section">
          <span className="pref-section-title">
            保存済みプリセット（各プリセットの変更は自動保存されます）
          </span>
          <div className="account-list">
            {presets.map((preset) => {
              const isActive = preset.id === activePresetId;
              const isEditing = editingPresetId === preset.id;

              return (
                <div key={preset.id} className="account-row">
                  <div className="account-row-main">
                    {isEditing ? (
                      <form
                        className="account-rename-form"
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleConfirmRename(preset.id);
                        }}
                      >
                        <input
                          type="text"
                          className="text-input account-rename-input"
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              e.preventDefault();
                              e.stopPropagation();
                              setEditingPresetId(null);
                              setEditingName('');
                            }
                          }}
                          aria-label="プリセット名を変更"
                          autoFocus
                        />
                      </form>
                    ) : (
                      <button
                        type="button"
                        className="preset-row-select"
                        onClick={() => onSelectPreset(preset.id)}
                      >
                        <span className="account-row-name">
                          {preset.name}
                          {isActive && <span className="preset-active-badge">使用中</span>}
                        </span>
                        <span className="account-row-sub">
                          {preset.columns.length} col
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="account-row-actions">
                    {isEditing ? (
                      <>
                        <button
                          type="button"
                          className="icon-btn"
                          disabled={!editingName.trim()}
                          onClick={() => handleConfirmRename(preset.id)}
                          title="名前を保存"
                          aria-label="名前を保存"
                        >
                          <Check size={14} strokeWidth={2} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => {
                            setEditingPresetId(null);
                            setEditingName('');
                          }}
                          title="キャンセル"
                          aria-label="キャンセル"
                        >
                          <X size={14} strokeWidth={1.75} />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => {
                            setEditingPresetId(preset.id);
                            setEditingName(preset.name);
                          }}
                          title="プリセット名を変更"
                          aria-label={`${preset.name}の名前を変更`}
                        >
                          <Pencil size={13} strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => onDuplicatePreset(preset.id)}
                          title="このプリセットを複製"
                          aria-label={`${preset.name}を複製`}
                        >
                          <Copy size={13} strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          disabled={presets.length <= 1}
                          onClick={() => onDeletePreset(preset.id)}
                          title={
                            presets.length <= 1
                              ? '最後のプリセットは削除できません'
                              : 'このプリセットを削除'
                          }
                          aria-label={`${preset.name}を削除`}
                        >
                          <Trash2 size={14} strokeWidth={1.75} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="pref-section">
          <span className="pref-section-title">新しいプリセットを作成</span>
          <form onSubmit={handleCreateSubmit} className="pref-card">
            <div className="field-group">
            <label className="field-label" htmlFor="preset-new-name">
              プリセット名
            </label>
            <input
              id="preset-new-name"
              type="text"
              className="text-input"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="例: 仕事用 / 情報収集用 / イベント監視用"
              required
            />
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={copyCurrent}
              onChange={(e) => setCopyCurrent(e.target.checked)}
            />
            <span>現在のカラム構成を引き継いで作成する（オフで空のレイアウト）</span>
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary" disabled={!newName.trim()}>
              <Plus size={14} strokeWidth={2} />
              <span>プリセットを追加</span>
            </button>
          </div>
          </form>
        </section>
      </div>

      <div className="modal-footer">
        <button type="button" className="btn" onClick={onClose}>
          閉じる
        </button>
      </div>
    </dialog>
  );
}
