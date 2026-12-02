import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../App'

describe('The Skeld // Among Us CPU Dispatch', () => {
  it.each([
    [/Security.*MLQ/i, 'mlq-policy-1'],
    [/Weapons.*MLFQ/i, 'mlfq-policy-1'],
  ] as const)('validates visible process priorities for %s queue policies', async (room, policyId) => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: room }))
    fireEvent.change(document.getElementById(policyId)!, { target: { value: 'NPP' } })
    fireEvent.change(screen.getByLabelText('P1 Priority'), { target: { value: '' } })
    await user.click(screen.getByRole('button', { name: /DISPATCH CPU/i }))
    expect(screen.getByRole('alert')).toHaveTextContent('P1: Priority must be a non-negative integer')
    expect(screen.queryByRole('region', { name: 'Task Telemetry and Gantt Chart' })).not.toBeInTheDocument()
  })

  it('invalidates telemetry and comparison when process inputs change', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: /EMERGENCY MEETING/i }))
    fireEvent.change(screen.getByLabelText('P1 Burst Time'), { target: { value: '9' } })
    expect(screen.queryByRole('region', { name: /All 8 Algorithms Comparison/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Task Telemetry and Gantt Chart' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /DISPATCH CPU/i }))
    const telemetry = screen.getByRole('region', { name: 'Task Telemetry and Gantt Chart' })
    expect(within(telemetry).getByText('4 CREW • TET 26')).toBeInTheDocument()
  })

  it('does not relabel a previous schedule when a room fails validation', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: /Navigation.*Round Robin/i }))
    fireEvent.change(screen.getByLabelText('TIME QUANTUM'), { target: { value: '0' } })
    await user.click(screen.getByRole('button', { name: /Cafeteria.*FCFS/i }))
    expect(screen.getByText('TASK TELEMETRY — FCFS')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Navigation.*Round Robin/i }))
    expect(screen.getByRole('alert')).toHaveTextContent('Quantum must be a positive integer')
    expect(screen.queryByRole('region', { name: 'Task Telemetry and Gantt Chart' })).not.toBeInTheDocument()
  })

  it('passes process priorities to configurable MLFQ priority policies and displays the actual initial queue', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: /Weapons.*MLFQ/i }))
    expect(screen.getByLabelText('P3 Queue')).toHaveValue(1)
    expect(screen.getByLabelText('P3 Queue')).toBeDisabled()
    fireEvent.change(document.getElementById('mlfq-policy-1')!, { target: { value: 'NPP' } })
    await user.click(screen.getByRole('button', { name: /DISPATCH CPU/i }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText('MLFQ QUEUE TRACKS')).toBeInTheDocument()
    expect(screen.getByLabelText('P1 Priority')).toHaveValue(2)
  })

  it('uses the editable RR service demotion budget in MLFQ', async () => {
    const user = userEvent.setup()
    const { container } = render(<App />)
    await user.click(screen.getByRole('button', { name: /^Clear$/i }))
    fireEvent.change(screen.getByLabelText('P1 Burst Time'), { target: { value: '8' } })
    await user.click(screen.getByRole('button', { name: /Weapons.*MLFQ/i }))
    fireEvent.change(document.getElementById('mlfq-demote-1')!, { target: { value: 'service' } })
    fireEvent.change(document.getElementById('mlfq-budget-1')!, { target: { value: '3' } })
    await user.click(screen.getByRole('button', { name: /DISPATCH CPU/i }))
    const blocks = container.querySelectorAll('.skeld-gantt-block')
    expect(blocks[0]).toHaveAttribute('title', 'P1 (0–2, burst 2)')
    expect(blocks[1]).toHaveAttribute('title', 'P1 (2–3, burst 1)')
    expect(blocks[1]).toHaveTextContent('Q1·RR')
    expect(blocks[2]).toHaveTextContent('Q2·RR')
  })

  it('rejects invalid MLQ assignments instead of silently changing the comparison workload', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: /Security.*MLQ/i }))
    fireEvent.change(screen.getByLabelText('P1 Queue'), { target: { value: '8' } })
    await user.click(screen.getByRole('button', { name: /EMERGENCY MEETING/i }))
    expect(screen.getByRole('alert')).toHaveTextContent('P1: Queue must be between 1 and 2')
    expect(screen.queryByText('EMERGENCY MEETING — ALL 8 ALGORITHMS RANKED')).not.toBeInTheDocument()
  })

  it('rejects blank queue priorities and invalidates telemetry after configuration edits', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: /Security.*MLQ/i }))
    fireEvent.change(document.getElementById('mlq-prio-1')!, { target: { value: '' } })
    expect(screen.queryByText('TASK TELEMETRY — MLQ')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /DISPATCH CPU/i }))
    expect(screen.getByRole('alert')).toHaveTextContent('Queue 1 priority must be a non-negative integer')
  })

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
    await user.click(screen.getByRole('button', { name: /DISPATCH CPU/i }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText('TASK TELEMETRY — MLQ')).toBeInTheDocument()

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
