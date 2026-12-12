import { describe, test, expect } from 'bun:test';
globalThis.window = { addEventListener() {} };
globalThis.document = { readyState: 'loading', addEventListener() {} };
await import('./data.js');
const shf = window.SHF;
describe('shared review loading', () => {
  test('summary reflects the displayed review rows', () => {
    expect(shf.summarizeReviews([{rating:5},{rating:5},{rating:5}])).toEqual({avg:5,count:3});
    expect(shf.summarizeReviews([])).toEqual({avg:0,count:0});
  });
  test('reviewer names come from the safe projection, without profile joins', async () => {
    window.SHFCloud = {ready:Promise.resolve({rpc: async (name,args) => {
      expect(name).toBe('list_property_reviews_public');
      expect(args).toEqual({_property_ids:['property-one']});
      return {data:[{rating:5,reviewer_name:'Student',reviewer_avatar:null}],error:null};
    }})};
    const result = await shf.loadPropertyReviews(['property-one']);
    expect(result.data[0].profiles).toEqual({full_name:'Student',selfie_url:null});
  });
  test('loading failure remains distinguishable from no reviews', async () => {
    window.SHFCloud = {ready:Promise.resolve({rpc:async()=>({data:null,error:{message:'Unavailable'}})})};
    const result = await shf.loadPropertyReviews(['property-one']);
    expect(result.error).not.toBeNull();
    expect(result.data).toEqual([]);
  });
});
