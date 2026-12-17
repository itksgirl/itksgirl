"""Prepare a fixed Bell circuit for one IBM backend. Does NOT submit a job.

Run outside the public site directory; output contains the ISA circuit, not keys.
Install qiskit and qiskit-ibm-runtime in a virtual environment first.
"""
import json
import os
from pathlib import Path
from qiskit import QuantumCircuit
from qiskit.qasm3 import dumps
from qiskit.transpiler import generate_preset_pass_manager
from qiskit_ibm_runtime import QiskitRuntimeService


def main():
    required = ('IBM_QUANTUM_API_KEY', 'IBM_QUANTUM_INSTANCE_CRN', 'IBM_QUANTUM_BACKEND')
    if any(not os.environ.get(key) for key in required):
        raise SystemExit('Configure IBM_QUANTUM_API_KEY, IBM_QUANTUM_INSTANCE_CRN e IBM_QUANTUM_BACKEND no ambiente local seguro.')
    service = QiskitRuntimeService(
        channel='ibm_quantum_platform',
        token=os.environ['IBM_QUANTUM_API_KEY'],
        instance=os.environ['IBM_QUANTUM_INSTANCE_CRN'],
    )
    backend = service.backend(os.environ['IBM_QUANTUM_BACKEND'])
    if backend.configuration().simulator:
        raise SystemExit('Selecione hardware real, não um simulador.')
    circuit = QuantumCircuit(2, 2)
    circuit.h(0)
    circuit.cx(0, 1)
    circuit.measure([0, 1], [0, 1])
    compiled = generate_preset_pass_manager(backend=backend, optimization_level=1, seed_transpiler=42).run(circuit)
    payload = {'backend': backend.name, 'qasm': dumps(compiled), 'register': 'c', 'bits': 2}
    output = Path('quantum-bell-config.json')
    # Avoid silently replacing a previously reviewed circuit configuration.
    with output.open('x', encoding='utf-8') as handle:
        json.dump(payload, handle, ensure_ascii=False)
    print('Circuito preparado em quantum-bell-config.json. Nenhum job foi enviado. Use o conteúdo como IBM_QUANTUM_BELL_CIRCUIT no servidor.')


if __name__ == '__main__':
    main()
