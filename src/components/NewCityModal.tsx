import React, { useState } from 'react';
import { X } from 'lucide-react';

interface NewCityModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (name: string, stateOrRegion: string) => void;
}

export const NewCityModal: React.FC<NewCityModalProps> = ({ isOpen, onClose, onCreate }) => {
  const [name, setName] = useState('');
  const [region, setRegion] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreate(name.trim(), region.trim());
    setName('');
    setRegion('');
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="dialog-modal" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-header">
          <h3>New Empty City</h3>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={15} />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="dialog-form">
          <label>
            <span>Municipality Name</span>
            <input
              type="text"
              placeholder="e.g. Port Halcyon"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
              required
            />
          </label>
          <label>
            <span>State / Region (optional)</span>
            <input
              type="text"
              placeholder="e.g. ME"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
            />
          </label>
          <div className="dialog-actions">
            <button type="button" className="btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Create City Folder
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
