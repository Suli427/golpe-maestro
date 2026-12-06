import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { App } from './App';

describe('Página de inicio', () => {
  it('muestra el título del juego', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'Golpe Maestro' })).toBeInTheDocument();
  });

  it('muestra el aviso de proyecto de fans no oficial', () => {
    render(<App />);
    const aviso = screen.getByRole('contentinfo');
    expect(aviso).toBeVisible();
    expect(aviso).toHaveTextContent(/proyecto de fans no oficial/i);
    for (const empresa of ['Nintendo', 'Creatures', 'GAME FREAK', 'The Pokémon Company']) {
      expect(aviso).toHaveTextContent(empresa);
    }
  });
});
