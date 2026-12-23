<script lang="ts">
  import ServerStatus from './ServerStatus.svelte';
  import StorageSpace from './StorageSpace.svelte';
</script>

<div class="ms-4 mt-auto overflow-hidden rounded-lg">
  <StorageSpace />
</div>

<div class="mt-2 mb-6">
  <ServerStatus />
</div>
