import { expect, it } from "vitest";
import { councilEvidence } from "./councilEvidence.mts";

const body = {
  text: "A synthetic answer", council: ["a","b"].map(scholarId => ({scholarId, suggestion:"Try this"})),
  councilCoverage: {convened:3, answered:2, missing:[{scholarId:"c"}]},
  contract: {citedCardIds:["x","x","invented"], suppliedCardIds:["x","y"], sourceCardsUsed:["x"], sourceCards:[{id:"x"}]},
};
it("checks the screened perspectives and cited intersection without logging the content", () => {
  expect(councilEvidence(body)).toEqual({ usable:true, grounded:true, perspectives:2, shownSources:1 });
  expect(councilEvidence({...body, council:[body.council[0],body.council[0]]}).usable).toBe(false);
  expect(councilEvidence({...body, contract:{...body.contract,sourceCardsUsed:["x","y"]}}).grounded).toBe(false);
  expect(councilEvidence({...body, outputBlocked:true}).usable).toBe(false);
  expect(councilEvidence({...body, contract:{...body.contract,citedCardIds:[],sourceCardsUsed:[],sourceCards:[]}}).grounded).toBe(true);
});
