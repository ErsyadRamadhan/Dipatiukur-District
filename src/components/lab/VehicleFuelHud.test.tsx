import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useFuelStore, emptyFuelView } from '../../store/useFuelStore';
import { VehicleSpeedometerHud } from './VehicleSpeedometerHud';

afterEach(() => {
  cleanup();
  useFuelStore.setState(emptyFuelView);
});

function renderHud(touch = false) {
  useFuelStore.setState({
    capacityMl: 4200, ml: 2313, stopped: true,
    pump: { station: 'Sekeloa', x: 0, z: 0, yaw: 0, number: 3 },
  });
  render(<VehicleSpeedometerHud vehicle={{ variant: 'MATIC', label: 'Matic', speedKmh: 0, boosting: false }}
    showTouchControls={touch} onDismount={vi.fn()} onRepairCar={vi.fn()}/>);
}

it('validates a decimal order, accepts exact Max and hides driving controls during the cash animation', () => {
  renderHud();
  expect(screen.getByRole('meter', { name: 'Bensin' })).toHaveAttribute('aria-valuenow', '2.313');
  fireEvent.click(screen.getByRole('button', { name: /Isi bensin/ }));
  const dialog = screen.getByRole('dialog', { name: 'Isi bensin' });
  expect(dialog).toHaveAttribute('open');
  expect(screen.queryByTestId('motorcycle-riding-hud')).toBeNull();
  const input = screen.getByRole('textbox', { name: 'Berapa liter?' });
  fireEvent.change(input, { target: { value: '1.888' } });
  expect(screen.getByRole('button', { name: 'Isi bensin' })).toBeDisabled();
  fireEvent.change(input, { target: { value: '1,25' } });
  expect(screen.getByText('Rp12.500')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Maks' }));
  expect(input).toHaveValue('1,887');
  expect(screen.getByText('Rp18.870')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Isi 1,887 liter' }));
  expect(useFuelStore.getState().service?.requestedMl).toBe(1887);
  expect(screen.getByText('Petugas menyiapkan pompa')).toBeInTheDocument();
  fireEvent.keyDown(dialog, { key: 'Escape' });
  expect(useFuelStore.getState().service?.phase).toBe('prepare');
  act(() => useFuelStore.setState({ service: { phase: 'pay', deliveredMl: 1887, requestedMl: 1887 } }));
  expect(screen.getByText('Membayar tunai')).toBeInTheDocument();
  act(() => useFuelStore.setState({ service: null, ml: 4200 }));
  expect(screen.getByText('Tangki penuh')).toBeDisabled();
});

it('supports touch, Escape and stopping at the pump without submitting twice', () => {
  renderHud(true);
  fireEvent.click(screen.getByRole('button', { name: 'Isi bensin' }));
  fireEvent.click(screen.getByRole('button', { name: 'Tambah satu liter' }));
  expect(screen.getByRole('textbox')).toHaveValue('1,887');
  fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(useFuelStore.getState().ml).toBe(2313);
  act(() => useFuelStore.setState({ ml: 0, stopped: false }));
  expect(screen.getByText('Habis · Dorong')).toBeInTheDocument();
  expect(screen.getByText('Berhenti untuk isi bensin')).toBeDisabled();
});
