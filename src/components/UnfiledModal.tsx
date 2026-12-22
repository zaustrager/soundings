import React from 'react';
import { FilePlus2, X } from 'lucide-react';
import type { UnfiledReference } from '../types/soundings';

interface UnfiledModalProps {
  isOpen: boolean;
  onClose: () => void;
  unfiled: UnfiledReference[];
  onCreateStub: (token: string, normalizedId: string) => void;
}

export const UnfiledModal: React.FC<UnfiledModalProps> = ({
  isOpen,
  onClose,
  unfiled,
  onCreateStub,
}) => {
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="dialog-modal" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-header">
          <h3>Unfiled References ({unfiled.length})</h3>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={15} />
          </button>
        </div>
        <div className="unfiled-list">
          {unfiled.length === 0 ? (
            <p className="empty-hint">
              All @mentions currently resolve to filed dossiers.
            </p>
          ) : (
            unfiled.map((ref) => (
              <div key={ref.normalizedId} className="unfiled-row">
                <div>
                  <div className="ghost-pill inline-block">@{ref.token}</div>
                  <div className="cell-sub mono" style={{ marginTop: 4 }}>
                    Referenced in: {ref.mentionedInIds.join(', ')}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-ghost btn-xs"
                  onClick={() => {
                    onCreateStub(ref.token, ref.normalizedId);
                    onClose();
                  }}
                >
                  <FilePlus2 size={13} /> File Stub
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
