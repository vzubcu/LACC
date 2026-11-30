import { exactObject, fail } from './lte-json.mjs';
const HOSTS = ['claude-code', 'codex', 'gemini-cli', 'opencode', 'roo-code', 'cursor', 'rider', 'chatgpt', 'other', 'unknown'];
const FEATURES = ['nativeTools', 'toolSearch', 'programmaticCalling', 'isolatedCode'];
const STATES = ['unknown', 'configured', 'advertised', 'unsupported'];
export function hostDeclaration(value) {
  if (!exactObject(value, ['schema', 'host', 'features']) || value.schema !== 'lte.host.v1' ||
      !HOSTS.includes(value.host) || !exactObject(value.features, FEATURES) ||
      FEATURES.some(key => !STATES.includes(value.features[key]))) fail('invalid host declaration');
  return { host: value.host, evidence: 'operator-declared-unverified', features: Object.fromEntries(FEATURES.map(key => [key, value.features[key]])) };
}
export function capabilities(declaration = null) {
  const host = declaration === null ? {host:'unknown', evidence:'not-observed', features:Object.fromEntries(FEATURES.map(k=>[k,'unknown']))} : hostDeclaration(declaration);
  return { schema:'lte.capabilities.v1', stage:'LTE-11-candidate', runtime:{node:process.versions.node, platform:process.platform, arch:process.arch},
    host, implemented:['capabilities','route','catalog import','tools search','tools describe','plan validate','plan preview','run (fixture only)','workflow propose','workflow review','workflow verify','memory inspect','memory context','metrics compare','demo','workflow list','workflow store','adaptive','metrics regression'], planned:['standalone MCP transport','live writes','isolated code','native acceptance'],
    policy:{network:false, externalCalls:false, writes:false, arbitraryCode:false, autoInstall:false, hostSessionAccess:false},
    localArtifacts:{workflowStore:'explicit-only'},
    acceptance:{native:'UNVERIFIED', host:'UNVERIFIED', tokenSavings:'NOT_MEASURED'},
    note:'Host declarations are not verified capabilities or permissions.' };
}
export function route({toolCount, resultBytes, declaration = null}) {
  if (!Number.isSafeInteger(toolCount) || toolCount < 1 || toolCount > 10000 ||
      !Number.isSafeInteger(resultBytes) || resultBytes < 0 || resultBytes > 1000000000) fail('invalid workload estimate');
  const cap = capabilities(declaration);
  const small = toolCount <= 3 && resultBytes <= 8192;
  const indicated = ['toolSearch','programmaticCalling'].filter(key=>['configured','advertised'].includes(cap.host.features[key]));
  return {schema:'lte.route.v1', status:'advisory-only', route:small?'direct-native-if-authorized':indicated.length?'evaluate-native-optimization':'manual-bounded-native',
    workload:{toolCount,resultBytes}, hostEvidence:cap.host.evidence, declaredOptimizations:indicated,
    executionAvailable:false, authorizationGranted:false, tokenSavings:'NOT_MEASURED',
    reason:small?'small-workload-avoid-orchestration-overhead':indicated.length?'host-feature-declared-not-verified':'no-verified-programmatic-path',
    note:'Use only host-authorized tools. Route is advisory; only explicit fixture runs are implemented.'};
}
