import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Energias } from './Cartas';

describe('Energias', () => {
  it('distingue la Energía comodín y dice qué tipos puede ser', () => {
    render(
      <Energias
        energias={[
          { tipo: 'Agua', carta: null },
          { tipo: 'Agua', carta: 'j0-05', comodin: ['Agua', 'Oscuro'] },
          { tipo: 'Incoloro', carta: 'j0-06', comodin: ['Planta', 'Fuego', 'Agua', 'Rayo', 'Psíquico', 'Lucha', 'Oscuro', 'Metálico'] },
        ]}
      />,
    );
    expect(screen.getByRole('img', { name: 'Energía Agua' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Energía comodín: Agua u Oscuro' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Energía comodín: de cualquier tipo' })).toBeInTheDocument();
  });
});
