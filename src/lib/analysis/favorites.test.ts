import { describe, expect, it } from "vitest";
import {
  favoritesStorageKey,
  normalizeFavoriteId,
  toggleFavoriteInList,
} from "@/lib/analysis/favorites";

describe("analysis favorites helpers", () => {
  it("gera chaves isoladas por análise e categoria", () => {
    expect(favoritesStorageKey("an_1", "palette")).toBe("glowing:fav:palette:an_1");
    expect(favoritesStorageKey("an_1", "looks")).toBe("glowing:fav:looks:an_1");
  });

  it("normaliza e alterna itens sem duplicar", () => {
    expect(normalizeFavoriteId(" #c85a32 ")).toBe("#C85A32");

    const added = toggleFavoriteInList([], "#c85a32");
    expect(added).toEqual(["#C85A32"]);

    const addedSecond = toggleFavoriteInList(added, "#556b2f");
    expect(addedSecond).toEqual(["#C85A32", "#556B2F"]);

    const removed = toggleFavoriteInList(addedSecond, "#C85A32");
    expect(removed).toEqual(["#556B2F"]);
  });
});
