import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { WorkspacePreset } from '../../shared/types';
import { ModalDialog } from './ModalDialog';

interface PresetManagerDialogProps {
  open: boolean;
  presets: WorkspacePreset[];
  activePresetId: string;
  onClose: () => void;
  onSelectPreset: (presetId: string) => void;
  onCreatePreset: (payload: { name: string; copyCurrent: boolean }) => void;
  onRenamePreset: (presetId: string, nextName: string) => void;
  onDuplicatePreset: (presetId: string) => void;
  onMovePreset: (presetId: string, direction: -1 | 1) => void;
  onReorderPreset: (sourceId: string, targetId: string) => void;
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
  onMovePreset,
  onReorderPreset,
  onDeletePreset,
}: PresetManagerDialogProps) {
  const [newName, setNewName] = useState('');
  const [copyCurrent, setCopyCurrent] = useState(true);
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [draggingPresetId, setDraggingPresetId] = useState<string | null>(null);
  const [dragOverPresetId, setDragOverPresetId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    setNewName('');
    setCopyCurrent(true);
    setEditingPresetId(null);
    setEditingName('');
    setConfirmDeleteId(null);
  }, [open]);

  const isDuplicateName = (candidate: string, ignoreId?: string): boolean => {
    const normalized = candidate.trim().toLowerCase();
    if (!normalized) {
      return false;
    }
    return presets.some(
      (p) => p.id !== ignoreId && p.name.trim().toLowerCase() === normalized
    );
  };

  const isCreateDuplicate = isDuplicateName(newName);

  const handleCreateSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed || isDuplicateName(trimmed)) {
      return;
    }
    onCreatePreset({ name: trimmed, copyCurrent });
    setNewName('');
  };

  const handleConfirmRename = (presetId: string) => {
    const trimmed = editingName.trim();
    if (!trimmed || isDuplicateName(trimmed, presetId)) {
      return;
    }
    onRenamePreset(presetId, trimmed);
    setEditingPresetId(null);
    setEditingName('');
  };

  return (
    <ModalDialog
      open={open}
      title="ワークスペース（プリセット）管理"
      onClose={onClose}
    >
      <div className="modal-body">
        <section className="pref-section">
          <span className="pref-section-title">
            保存済みプリセット（各プリセットの変更は自動保存されます）
          </span>
          <div className="account-list">
            {presets.map((preset, idx) => {
              const isActive = preset.id === activePresetId;
              const isEditing = editingPresetId === preset.id;
              const isEditDuplicate =
                isEditing && isDuplicateName(editingName, preset.id);
              const isConfirmingDelete = confirmDeleteId === preset.id;
              const canDrag =
                presets.length > 1 && !isEditing && !isConfirmingDelete;

              return (
                <div
                  key={preset.id}
                  className="account-row"
                  draggable={canDrag}
                  data-dragging={draggingPresetId === preset.id || undefined}
                  data-drag-over={
                    (dragOverPresetId === preset.id &&
                      draggingPresetId !== null &&
                      draggingPresetId !== preset.id) ||
                    undefined
                  }
                  onDragStart={(e) => {
                    if (!canDrag) {
                      e.preventDefault();
                      return;
                    }
                    setDraggingPresetId(preset.id);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', preset.id);
                  }}
                  onDragOver={(e) => {
                    if (!draggingPresetId || draggingPresetId === preset.id) {
                      return;
                    }
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverPresetId !== preset.id) {
                      setDragOverPresetId(preset.id);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverPresetId === preset.id) {
                      setDragOverPresetId(null);
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const sourceId =
                      draggingPresetId || e.dataTransfer.getData('text/plain');
                    if (sourceId && sourceId !== preset.id) {
                      onReorderPreset(sourceId, preset.id);
                    }
                    setDraggingPresetId(null);
                    setDragOverPresetId(null);
                  }}
                  onDragEnd={() => {
                    setDraggingPresetId(null);
                    setDragOverPresetId(null);
                  }}
                >
                  <div className="account-row-main">
                    {presets.length > 1 && !isEditing && (
                      <span
                        className="row-drag-handle"
                        title="ドラッグして並び替え"
                        aria-hidden="true"
                      >
                        <GripVertical size={13} strokeWidth={1.75} />
                      </span>
                    )}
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
                          aria-invalid={isEditDuplicate || undefined}
                          autoFocus
                        />
                        {isEditDuplicate && (
                          <span
                            className="field-hint"
                            role="alert"
                            style={{ color: 'var(--danger-text)' }}
                          >
                            同名のプリセットが既に存在します
                          </span>
                        )}
                      </form>
                    ) : (
                      <button
                        type="button"
                        className="preset-row-select"
                        onClick={() => onSelectPreset(preset.id)}
                      >
                        <span className="account-row-name">
                          <span className="account-row-name-text">{preset.name}</span>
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
                          disabled={!editingName.trim() || isEditDuplicate}
                          onClick={() => handleConfirmRename(preset.id)}
                          title={
                            isEditDuplicate
                              ? '同名のプリセットが既に存在します'
                              : '名前を保存'
                          }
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
                    ) : isConfirmingDelete ? (
                      <>
                        <button
                          type="button"
                          className="btn btn-danger backup-restore-btn"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            onDeletePreset(preset.id);
                          }}
                        >
                          削除確定
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost backup-restore-btn"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          中止
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="icon-btn"
                          disabled={idx === 0}
                          onClick={() => onMovePreset(preset.id, -1)}
                          title="上へ移動"
                          aria-label={`${preset.name}を上へ移動`}
                        >
                          <ArrowUp size={13} strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          disabled={idx === presets.length - 1}
                          onClick={() => onMovePreset(preset.id, 1)}
                          title="下へ移動"
                          aria-label={`${preset.name}を下へ移動`}
                        >
                          <ArrowDown size={13} strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => {
                            setConfirmDeleteId(null);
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
                          onClick={() => setConfirmDeleteId(preset.id)}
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
            {isCreateDuplicate && (
              <span className="field-hint" style={{ color: 'var(--danger-text)' }}>
                同じ名前のプリセットが既に存在します
              </span>
            )}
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
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!newName.trim() || isCreateDuplicate}
            >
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
    </ModalDialog>
  );
}
