import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../App'

describe('The Skeld // Among Us CPU Dispatch', () => {
  it('renders directly into the split-cockpit HUD with no login screen', () => {
    render(<App />)

    expect(screen.getByText('THE SKELD // CPU DISPATCH')).toBeInTheDocument()
    expect(screen.getByText('CREWMATE MANIFEST')).toBeInTheDocument()
    expect(screen.getByText('TASK TELEMETRY — FCFS')).toBeInTheDocument()
    expect(screen.queryByText(/LOGIN/i)).not.toBeInTheDocument()
  })

  it('switches rooms, adds a crewmate, and runs Emergency Meeting comparison', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: /Navigation.*Round Robin/i }))
    expect(screen.getByLabelText('TIME QUANTUM')).toHaveValue(2)
    expect(screen.getByText('RR QUEUE TRACKS (Q=2)')).toBeInTheDocument()
    expect(screen.getByText('Queue 1')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Security.*MLQ/i }))
    expect(screen.queryByText('PRIO')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Add/i }))
    expect(screen.getByLabelText('P5 Arrival Time')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /EMERGENCY MEETING/i }))
    expect(screen.getByText('EMERGENCY MEETING — ALL 8 ALGORITHMS RANKED')).toBeInTheDocument()
    expect(screen.getByText('👑 #1')).toBeInTheDocument()
  })

  it('renders separate Gantt columns when a process repeats across arrival boundaries', async () => {
    const user = userEvent.setup()
    const { container } = render(<App />)

    // Switch to SRTF (MedBay) and enter the exact 5-process notebook example
    await user.click(screen.getByRole('button', { name: /MedBay.*SRTF/i }))
    await user.click(screen.getByRole('button', { name: /Add/i }))

    const inputs: [string, string][] = [
      ['P1 Arrival Time', '5'], ['P1 Burst Time', '4'],
      ['P2 Arrival Time', '7'], ['P2 Burst Time', '2'],
      ['P3 Arrival Time', '0'], ['P3 Burst Time', '2'],
      ['P4 Arrival Time', '2'], ['P4 Burst Time', '1'],
      ['P5 Arrival Time', '8'], ['P5 Burst Time', '1'],
    ]
    for (const [label, value] of inputs) {
      const field = screen.getByLabelText(label)
      await user.clear(field)
      await user.type(field, value)
    }

    await user.click(screen.getByRole('button', { name: /DISPATCH CPU/i }))

    const columns = Array.from(container.querySelectorAll('[data-gantt-column]')).map(
      (el) => el.getAttribute('data-gantt-column'),
    )
    expect(columns).toEqual(['P3', 'P4', 'IDLE', 'P1', 'P1', 'P1', 'P5', 'P2'])
    expect(screen.getAllByText('0.80')).toHaveLength(2)
    expect(screen.getByText('2.80')).toBeInTheDocument()
    expect(screen.getByText('↑ TET')).toBeInTheDocument()
  })
})
