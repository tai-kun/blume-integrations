import { vi, test, expect, describe } from "vite-plus/test";

import { typeTableDetailsIds } from "../../src/type-table-details-ids/index.js";
import { asSetupParams } from "../_helpers.js";

describe("typeTableDetailsIds", () => {
  test("middleware を登録する", async () => {
    // 準備
    const addMiddleware = vi.fn<(middleware: { entrypoint: string }) => void>();
    const integration = typeTableDetailsIds();
    const setup = integration.hooks["astro:config:setup"];

    // 実行
    await setup?.(asSetupParams({ addMiddleware }));

    // 検証
    expect(integration.name).toBe("blume-type-table-details-ids");
    expect(setup).toBeDefined();
    expect(addMiddleware).toHaveBeenCalledWith(expect.objectContaining({ order: "post" }));
    const entrypoint = addMiddleware.mock.calls[0]?.[0]?.entrypoint;
    expect(entrypoint).toMatch(/type-table-details-ids[\\/]middleware\.js$/);
  });
});
