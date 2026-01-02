const $list = document.getElementById('list');
const $submit = document.getElementById('submit');
const $add = document.getElementById('add');
const $cancel = document.getElementById('cancel');
const $live = document.getElementById('live');

let mode = "create"; // or "edit"
let components = []; // from selection
let rows = []; // [{componentId, name, min, max}]

function render() {
    $list.innerHTML = "";
    // Header row
    const hdr = document.createElement('div');
    hdr.className = 'row';
    hdr.innerHTML = '<div><span class="small">Component</span></div><div><span class="small">Min</span></div><div><span class="small">Max</span></div><div></div>';
    $list.appendChild(hdr);

    rows.forEach((r, idx) => {
        const row = document.createElement('div');
        row.className = 'row';

        const compCell = document.createElement('div');
        const sel = document.createElement('select');
        sel.style.width = '100%';
        components.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c.componentId || c.id;
            opt.textContent = c.name;
            sel.appendChild(opt);
        });
        sel.value = r.componentId;
        sel.onchange = (e) => { rows[idx].componentId = sel.value; };
        compCell.appendChild(sel);

        const minCell = document.createElement('div');
        const minInput = document.createElement('input');
        minInput.type = 'number';
        minInput.placeholder = 'min';
        minInput.value = r.min !== undefined && r.min !== null && isFinite(r.min) ? r.min : '';
        minInput.oninput = () => { rows[idx].min = minInput.value === '' ? '' : Number(minInput.value); };
        minCell.appendChild(minInput);

        const maxCell = document.createElement('div');
        const maxInput = document.createElement('input');
        maxInput.type = 'number';
        maxInput.placeholder = 'max';
        maxInput.value = r.max !== undefined && r.max !== null && isFinite(r.max) ? r.max : '';
        maxInput.oninput = () => { rows[idx].max = maxInput.value === '' ? '' : Number(maxInput.value); };
        maxCell.appendChild(maxInput);

        const removeCell = document.createElement('div');
        removeCell.className = 'remove';
        removeCell.textContent = '✕';
        removeCell.onclick = () => { rows.splice(idx, 1); render(); };

        row.appendChild(compCell);
        row.appendChild(minCell);
        row.appendChild(maxCell);
        row.appendChild(removeCell);
        $list.appendChild(row);
    });

    // Button label by mode
    $submit.textContent = mode === "edit" ? "Save" : "Create";
}

function addRow() {
    if (components.length === 0) return;
    rows.push({ componentId: components[0].componentId || components[0].id, min: '', max: '' });
    render();
}

onmessage = (event) => {
    const msg = event.data.pluginMessage;
    if (!msg) return;
    if (msg.type === "INIT") {
        mode = msg.mode || "create";
        if (mode === "create") {
            const comps = (msg.payload && msg.payload.components) || [];
            // Normalize to {componentId, name}
            components = comps.map(c => ({ componentId: c.id || c.componentId, name: c.name }));
            if (components.length > 0) {
                // Seed one row per selected component with simple ranges guessed
                // or start empty
                rows = components.map((c, i) => ({ componentId: c.componentId, min: i === 0 ? '' : '', max: i === 0 ? 600 : '' }));
            } else {
                rows = [];
            }
            // If no selection, still allow adding rows after user selects later via edit
        } else if (mode === "edit") {
            const mapping = (msg.payload && msg.payload.mapping) || [];
            // mapping: [{componentId, name, min, max}]
            components = mapping.map(m => ({ componentId: m.componentId, name: m.name }));
            // Remove dup components in dropdown
            const seen = new Map();
            components = components.filter(c => (seen.has(c.componentId) ? false : (seen.set(c.componentId, 1), true)));
            rows = mapping.map(m => ({ componentId: m.componentId, min: m.min, max: m.max }));
        }
        if (rows.length === 0 && components.length > 0) addRow();
        render();
    }
};

$add.onclick = () => {
    if (components.length === 0) {
        alert("No components in selection. Close and re-run the plugin after selecting components or re-launch on a responsive frame to edit.");
        return;
    }
    addRow();
};

$submit.onclick = () => {
    if (rows.length === 0) {
        alert("Add at least one breakpoint row.");
        return;
    }
    // Filter out rows without a componentId
    const mapping = rows.filter(r => r.componentId).map(r => ({
        componentId: r.componentId,
        min: r.min === '' ? '' : Number(r.min),
        max: r.max === '' ? '' : Number(r.max)
    }));
    if (mode === "edit") {
        parent.postMessage({ pluginMessage: { type: "EDIT_SAVE", mapping, live: $live.checked } }, "*");
    } else {
        parent.postMessage({ pluginMessage: { type: "CREATE", mapping, live: $live.checked, frameName: "Responsive Frame" } }, "*");
    }
};

$cancel.onclick = () => {
    parent.postMessage({ pluginMessage: { type: "CANCEL" } }, "*");
};