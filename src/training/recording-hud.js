import recording from "./lfp.json";

const bytes = Uint8Array.from(atob(recording.samples), (byte) => byte.charCodeAt(0));
const buffer = new DataView(bytes.buffer);
const samples = Float64Array.from({ length: recording.sampleCount }, (_, index) =>
  buffer.getInt16(index * 2, true) * recording.scaleMicrovolts);

export function createRecordingHud(panel, { reducedMotion }) {
  const canvas = panel.querySelector("canvas");
  const context = canvas.getContext("2d");
  const rms = panel.querySelector("#lfp-rms");
  const peak = panel.querySelector("#lfp-peak");
  const trace = new Float64Array(recording.windowSamples);
  const step = reducedMotion ? 4 : 1;
  const interval = 1000 * recording.hopSamples / recording.sampleRateHz;
  let windowIndex = 0;
  let timer;
  let scaleBar = 0;

  function draw() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!context || !width || !height) return;
    const density = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    context.setTransform(density, 0, 0, density, 0, 0);

    const scaleWidth = 34;
    const plotWidth = width - scaleWidth - 1;
    const center = height / 2;
    context.strokeStyle = "#676761";
    context.lineWidth = .65;
    context.beginPath();
    context.moveTo(scaleWidth, center);
    context.lineTo(width, center);
    context.stroke();

    context.strokeStyle = "#ece6d7";
    context.lineWidth = 1;
    context.beginPath();
    trace.forEach((value, index) => {
      const x = scaleWidth + index * plotWidth / (trace.length - 1);
      const y = center - value * scaleBar * height / 50;
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.stroke();

    const halfBar = scaleBar * height / 2;
    const x = scaleWidth - 6;
    context.strokeStyle = "#b5b1a3";
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(x - 2, center - halfBar);
    context.lineTo(x + 2, center - halfBar);
    context.moveTo(x, center - halfBar);
    context.lineTo(x, center + halfBar);
    context.moveTo(x - 2, center + halfBar);
    context.lineTo(x + 2, center + halfBar);
    context.stroke();
  }

  function display(index) {
    const start = index * recording.hopSamples;
    const windowSamples = samples.subarray(start, start + recording.windowSamples);
    const mean = windowSamples.reduce((sum, value) => sum + value, 0) / windowSamples.length;
    let extreme = 0;
    windowSamples.forEach((value, i) => {
      trace[i] = value - mean;
      extreme = Math.max(extreme, Math.abs(trace[i]));
    });
    const span = Math.max(50, Math.ceil(extreme / 25) * 25);
    scaleBar = 50 / (2 * span + 8);
    const [amplitude, frequency] = recording.windows[index];
    rms.textContent = amplitude.toFixed(1);
    peak.textContent = String(frequency);
    panel.dataset.window = String(index);
    draw();
  }

  function advance() {
    if (document.hidden) return;
    windowIndex = (windowIndex + step) % recording.windows.length;
    display(windowIndex);
  }

  new ResizeObserver(draw).observe(canvas);
  display(windowIndex);
  return {
    show(visible) {
      window.clearInterval(timer);
      if (visible) timer = window.setInterval(advance, interval * step);
    },
  };
}
