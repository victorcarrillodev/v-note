import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { TooltipProvider } from "@vnote/shared/design";
import { RunnerProvider, RunOutput, type RunOptions, type RunResult, type RunnerApi } from "@vnote/modules/runner/ui";
import { editorEsMX } from "../../i18n/es-MX";
import { editorEn } from "../../i18n/en";
import { StdinField, useCodeRun } from "./codeRun";

function Harness({ code, language = "python" }: { code: string; language?: string }) {
  const runner = useCodeRun(language);
  return (
    <TooltipProvider>
      <button type="button" onClick={() => void runner.run(code)}>Ejecutar</button>
      <StdinField runner={runner} onRun={() => void runner.run(code)} />
      {runner.output && (
        <RunOutput
          result={runner.output}
          onClear={runner.clear}
          onSubmitInput={runner.awaitingInput ? runner.submitInput : undefined}
          onSendEof={runner.awaitingInput ? runner.sendEof : undefined}
        />
      )}
    </TooltipProvider>
  );
}

const dict = { "es-MX": editorEsMX, en: editorEn };

describe("useCodeRun + RunOutput interactivo para Python", () => {
  it("soporta múltiples turnos de input() con semilla estable y sin mostrar alerta roja", async () => {
    const user = userEvent.setup();
    const calls: RunOptions[] = [];
    const fakeRunner: RunnerApi = {
      supports: (lang) => lang === "python",
      async run(_lang, _code, opts): Promise<RunResult> {
        calls.push(opts ?? {});
        const lines = (opts?.stdin ?? "").split("\n").filter((l) => l !== "");
        if (opts?.interactiveInput === false) {
          return { ok: false, stdout: "", stderr: "", error: "EOFError: EOF when reading a line", needsInput: true, ms: 5 };
        }
        if (lines.length === 0) {
          return { ok: false, stdout: "Nombre: ", stderr: "", needsInput: true, inputPrompt: "Nombre: ", ms: 5 };
        }
        if (lines.length === 1) {
          return { ok: false, stdout: `Nombre: ${lines[0]}\nEdad: `, stderr: "", needsInput: true, inputPrompt: "Edad: ", ms: 5 };
        }
        return { ok: true, stdout: `Nombre: ${lines[0]}\nEdad: ${lines[1]}\nHola ${lines[0]} (${lines[1]})\n`, stderr: "", ms: 5 };
      },
    };

    await renderWithDictionaries(
      <RunnerProvider value={fakeRunner}>
        <Harness code='n = input("Nombre: ")\ne = input("Edad: ")\nprint(n, e)' />
      </RunnerProvider>,
      dict,
    );

    await user.click(screen.getByRole("button", { name: "Ejecutar" }));
    const field1 = await screen.findByLabelText("Nombre:");
    expect(screen.queryByRole("alert")).toBeNull();
    await user.type(field1, "Vic{Enter}");

    const field2 = await screen.findByLabelText("Edad:");
    expect(screen.queryByRole("alert")).toBeNull();
    await user.type(field2, "25{Enter}");

    expect(await screen.findByText(/Hola Vic \(25\)/)).toBeInTheDocument();
    expect(calls).toHaveLength(3);
    expect(calls[0]?.randomSeed).toBe(calls[1]?.randomSeed);
    expect(calls[1]?.randomSeed).toBe(calls[2]?.randomSeed);
    expect(calls[2]?.stdin).toBe("Vic\n25\n");
  });

  it("permite enviar EOF explícito en modo interactivo", async () => {
    const user = userEvent.setup();
    const run = vi.fn<RunnerApi["run"]>(async (_lang, _code, opts) => {
      if (opts?.interactiveInput === false) {
        return { ok: false, stdout: "Prompt: ", stderr: "", error: "EOFError: EOF when reading a line", needsInput: true, ms: 2 };
      }
      return { ok: false, stdout: "Prompt: ", stderr: "", needsInput: true, inputPrompt: "Prompt: ", ms: 2 };
    });

    await renderWithDictionaries(
      <RunnerProvider value={{ supports: () => true, run }}>
        <Harness code='input("Prompt: ")' />
      </RunnerProvider>,
      dict,
    );

    await user.click(screen.getByRole("button", { name: "Ejecutar" }));
    await screen.findByLabelText("Prompt:");
    await user.click(screen.getByRole("button", { name: /EOF/i }));

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(run.mock.calls.at(-1)?.[2]?.interactiveInput).toBe(false);
  });
});
