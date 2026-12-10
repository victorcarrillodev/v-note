import { describe, it, expect } from "vitest";
import { FakeGithub } from "../testSupport/fakeGithub";
import { syncWithDestination } from "../../domain/destination";
import { GitHubDestination } from "./githubDestination";

const enc = new TextEncoder();
const mk = (gh: FakeGithub) =>
  new GitHubDestination({ fetch: gh.fetch, token: gh.token, owner: "o", repo: "r" });

describe("GitHubDestination", () => {
  it("sube solo lo cambiado en un único commit, no crea commits si no hay cambios y descarga todo", async () => {
    const gh = new FakeGithub();
    const dest = mk(gh);
    const v1 = new Map([["app/workspaces.json", enc.encode("{}")], ["workspaces/1/a.md", enc.encode("v1")]]);
    expect((await syncWithDestination(dest, v1, 100)).status).toBe("success");
    const head1 = gh.headSha();
    expect(head1).not.toBeNull();

    expect((await syncWithDestination(dest, v1, 200)).status).toBe("unchanged");
    expect(gh.headSha()).toBe(head1);

    const v2 = new Map([["app/workspaces.json", enc.encode("{}")], ["workspaces/1/a.md", enc.encode("v2")]]);
    expect((await syncWithDestination(dest, v2, 300)).status).toBe("success");
    expect(gh.commits.size).toBe(2);

    const v3 = new Map([["app/workspaces.json", enc.encode("{}")]]);
    expect((await syncWithDestination(dest, v3, 400)).status).toBe("success");
    const dl = await dest.downloadAll();
    expect(dl.ok).toBe(true);
    if (dl.ok) expect([...dl.value.keys()].sort()).toEqual(["app/workspaces.json"]);
  });

  it("checkConnection falla con AUTH si el token es inválido", async () => {
    const gh = new FakeGithub();
    const dest = new GitHubDestination({ fetch: gh.fetch, token: "ghp_mal", owner: "o", repo: "r" });
    const r = await dest.checkConnection();
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.kind).toBe("AUTH");
  });

  it("si la rama se movió por fuera, falla con REF_CONFLICT y no pierde nada", async () => {
    const gh = new FakeGithub();
    const dest = mk(gh);
    const v1 = new Map([["a.md", enc.encode("1")]]);
    expect((await syncWithDestination(dest, v1, 1)).status).toBe("success");
    gh.inject({ match: /^PATCH .*\/git\/refs\//, status: 422, body: { message: "Update is not a fast forward" } });
    const head = gh.headSha();
    const r = await syncWithDestination(dest, new Map([["a.md", enc.encode("2")]]), 2);
    expect(r.status).toBe("failed");
    if (r.status === "failed") { expect(r.error.kind).toBe("REF_CONFLICT"); expect(r.error.retryable).toBe(true); }
    expect(gh.headSha()).toBe(head);
  });

  it("un token sin permiso de escritura se rechaza en checkConnection", async () => {
    const gh = new FakeGithub();
    gh.canPush = false;
    const r = await mk(gh).checkConnection();
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.kind).toBe("NO_PERMISSION");
  });

  it("T-029: downloadFiles descarga únicamente los blobs solicitados del árbol HEAD", async () => {
    const gh = new FakeGithub();
    const dest = mk(gh);
    const files = new Map([
      ["app/workspaces.json", enc.encode('{"version":3}')],
      ["workspaces/1/a.md", enc.encode("alfa")],
      ["workspaces/1/b.md", enc.encode("beta")],
    ]);
    expect((await syncWithDestination(dest, files, 100)).status).toBe("success");

    gh.requests.length = 0;
    const res = await dest.downloadFiles(["app/workspaces.json", "workspaces/1/b.md"]);
    expect(res.ok).toBe(true);
    if (!res.ok) throw new Error(res.error.message);

    expect([...res.value.keys()].sort()).toEqual(["app/workspaces.json", "workspaces/1/b.md"]);
    expect(new TextDecoder().decode(res.value.get("app/workspaces.json"))).toBe('{"version":3}');
    expect(new TextDecoder().decode(res.value.get("workspaces/1/b.md"))).toBe("beta");

    const blobGets = gh.requests.filter((r) => r.method === "GET" && r.url.includes("/git/blobs/"));
    expect(blobGets).toHaveLength(2);
  });

  it("T-030: applyChanges rechaza con REF_CONFLICT si expectedRevision no coincide con el HEAD actual sin crear commit", async () => {
    const gh = new FakeGithub();
    const dest = mk(gh);
    const v1 = new Map([["a.md", enc.encode("1")]]);
    const r1 = await syncWithDestination(dest, v1, 100);
    expect(r1.status).toBe("success");
    const head1 = gh.headSha();

    // Otro equipo hace push por fuera
    const head2 = await gh.externalCommit({ "a.md": "remoto" });
    const commitsBefore = gh.commits.size;

    const rConflict = await dest.applyChanges({
      put: [{ path: "a.md", bytes: enc.encode("local"), sha256: "abc", size: 5 }],
      remove: [],
      nextManifest: { version: 4, updatedAt: 200, files: {} },
      expectedRevision: head1,
    });
    expect(rConflict.ok).toBe(false);
    if (!rConflict.ok) {
      expect(rConflict.error.kind).toBe("REF_CONFLICT");
      expect(rConflict.error.retryable).toBe(true);
    }
    expect(gh.commits.size).toBe(commitsBefore);
    expect(gh.headSha()).toBe(head2);

    // También rechaza expectedRevision: null cuando ya existe un HEAD
    const rNullConflict = await dest.applyChanges({
      put: [],
      remove: [],
      nextManifest: { version: 4, updatedAt: 201, files: {} },
      expectedRevision: null,
    });
    expect(rNullConflict.ok).toBe(false);
    if (!rNullConflict.ok) {
      expect(rNullConflict.error.kind).toBe("REF_CONFLICT");
      expect(rNullConflict.error.retryable).toBe(true);
    }
  });

  it("T-031: listRevisions lista commits recientes y downloadRevision descarga el árbol de un commit pasado sin el manifiesto", async () => {
    const gh = new FakeGithub();
    const dest = mk(gh);

    await syncWithDestination(dest, new Map([["a.md", enc.encode("uno")]]), 1_000);
    const rev1 = gh.headSha()!;
    await syncWithDestination(
      dest,
      new Map([["a.md", enc.encode("dos")], ["b.md", enc.encode("nuevo")]]),
      2_000,
    );
    const rev2 = gh.headSha()!;

    const listRes = await dest.listRevisions({ limit: 5 });
    expect(listRes.ok).toBe(true);
    if (!listRes.ok) throw new Error(listRes.error.message);
    expect(listRes.value.map((r) => r.id)).toEqual([rev2, rev1]);
    expect(listRes.value[0]!.createdAt).toBeGreaterThan(0);
    expect(listRes.value[0]!.label.length).toBeGreaterThan(0);

    const dlRev1 = await dest.downloadRevision(rev1);
    expect(dlRev1.ok).toBe(true);
    if (!dlRev1.ok) throw new Error(dlRev1.error.message);
    expect([...dlRev1.value.keys()].sort()).toEqual(["a.md"]);
    expect(new TextDecoder().decode(dlRev1.value.get("a.md"))).toBe("uno");
  });
});
