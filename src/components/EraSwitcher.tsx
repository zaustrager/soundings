import React from 'react';
import type { EraDefinition } from '../types/soundings';

interface EraSwitcherProps {
  eras: EraDefinition[];
  activeEraId: string;
  onSelectEra: (eraId: string) => void;
}

export const EraSwitcher: React.FC<EraSwitcherProps> = ({
  eras,
  activeEraId,
  onSelectEra,
}) => {
  return (
    <div className="era-switcher" role="group" aria-label="Historical Era">
      <span className="era-label mono">ERA</span>
      <div className="era-pills">
        {eras.map((era) => (
          <button
            key={era.id}
            type="button"
            className={`era-pill mono ${era.id === activeEraId ? 'active' : ''}`}
            onClick={() => onSelectEra(era.id)}
          >
            {era.label}
          </button>
        ))}
      </div>
    </div>
  );
};
