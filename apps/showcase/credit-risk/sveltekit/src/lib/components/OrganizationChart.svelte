<script lang="ts">
  import { objectProps, type OrgNode } from '$lib/elements';

  export let nodes: OrgNode[] = [];

  $: props = { nodes };
</script>

<awc-organization-chart use:objectProps={props} {...$$restProps}></awc-organization-chart>
