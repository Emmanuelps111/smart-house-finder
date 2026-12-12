 # Architecture rules

- The landlord property form enhances native select values with themed custom listboxes; keep the native fields synchronized so publishing and edit-prefill use the same values.
- Keep roommate compatibility and equal-share estimates in the browser-safe roommate math module, with unit tests, so cards and calculation checks use identical logic.
- Load displayed reviews through the narrow public review RPC and shared data helpers; never embed private profiles or assume a reviewer foreign key to profiles.
- Use the additive listing landlord RPC for public profiles; only approved listing owners are visible and contact numbers remain signed-in-only.
