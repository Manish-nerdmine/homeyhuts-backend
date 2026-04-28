#!/bin/bash

echo "Using TOKEN: $TOKEN"

# Change directory to .github/workflows
cd .github/workflows

# Retrieve GitHub token from secrets
TOKEN="$TOKEN"

trigger_workflow() {
    local workflow_name="$1"
    echo "Triggering workflow: $workflow_name"
    curl -X POST \
      -H "Authorization: Bearer $TOKEN" \
      -H "Accept: application/vnd.github.v3+json" \
      "https://api.github.com/repos/HomeyHuts/homeyhuts-backend/actions/workflows/$workflow_name/dispatches" \
      -d '{"ref": "main"}'
}

trigger_workflow "prod-auth.yml"
trigger_workflow "prod-booking.yml"
trigger_workflow "prod-campaign.yml"
trigger_workflow "prod-channelManager.yml"
trigger_workflow "prod-channelManagerX.yml"
trigger_workflow "prod-cms.yml"
trigger_workflow "prod-file.yml"
trigger_workflow "prod-lms.yml"
trigger_workflow "prod-hostItYourself.yml"
trigger_workflow "prod-notification.yml"
trigger_workflow "prod-property.yml"
trigger_workflow "prod-schedule.yml"
