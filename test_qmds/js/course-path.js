import { PythonEditorInput } from "./python-editor-input.js";

const tests = `
cases = [
    ([["110","121"],["121","210"],["210","213"],["213","221"],
      ["221","310"],["310","313"]], ["110", "121", "210", "213", "221", "310", "313"]),
    ([["210","213"],["110","210"]], ["110", "210", "213"]),
    ([["221","213"],["213","310"],["110","221"]], ["110", "221", "213", "310"]),
    ([["121","221"]], ["121", "221"]),
]
for pairs, expected in cases:
    print("Input:", pairs)
    result = find_course_path(pairs)
    if result != expected:
        print("Expected:", repr(expected), "Received:", repr(result))
        break
    print("Passed:", result)
else:
    print("All checks passed!")
`;

// Keep student loops off the UI thread so Reset can always interrupt them.
async function runChecks({ data }) {
  try {
    const indexURL = "https://cdn.jsdelivr.net/pyodide/v0.25.0/full/";
    importScripts(indexURL + "pyodide.js");
    const python = await loadPyodide({ indexURL });
    const lines = [];
    python.setStdout({ batched: line => lines.push(line) });
    python.runPython(data.code);
    python.runPython(data.tests);
    postMessage({ output: lines.join("\n") });
  } catch (error) {
    postMessage({ error: String(error) });
  }
}

export function mountCoursePath() {
  const editor = PythonEditorInput.mountPlayable(document.querySelector("#course-path-editor"), {
    defaultCode: `def find_course_path(pairs):
    # Return a list of course numbers as strings in prerequisite order.
    pass`,
  });
  editor.editor.setAttribute("aria-label", "Python course path solution");
  editor.stdout.setAttribute("aria-live", "polite");
  const check = document.querySelector("#course-check");
  let worker;
  function stop() {
    worker?.terminate();
    worker = null;
    check.disabled = false;
    editor.editor.readOnly = false;
  }
  document.querySelector("#course-reset").onclick = () => {
    stop();
    editor.reset();
  };
  check.onclick = () => {
    const script = new Blob(["self.onmessage = ", runChecks.toString()], { type: "text/javascript" });
    const url = URL.createObjectURL(script);
    worker = new Worker(url);
    URL.revokeObjectURL(url);
    check.disabled = true;
    editor.editor.readOnly = true;
    editor.status.textContent = "";
    editor.setStdout("Loading Python and checking your answer…");
    worker.onmessage = ({ data }) => {
      stop();
      editor.setStdout(data.error || data.output, { isError: Boolean(data.error) });
    };
    worker.onerror = () => {
      stop();
      editor.setStdout("Python could not start. Check your connection and try again.", { isError: true });
    };
    worker.postMessage({ code: editor.editor.value, tests });
  };
}
