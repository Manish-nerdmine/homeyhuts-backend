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
      -d '{"ref": "dev"}'
}

trigger_workflow "dev-auth.yml"
trigger_workflow "dev-booking.yml"
trigger_workflow "dev-campaign.yml"
trigger_workflow "dev-channelManager.yml"
trigger_workflow "dev-cms.yml"
trigger_workflow "dev-file.yml"
trigger_workflow "dev-lms.yml"
trigger_workflow "dev-notification.yml"
trigger_workflow "dev-property.yml"
trigger_workflow "dev-travelAgent.yml"
trigger_workflow "dev-hostItYourself.yml"
trigger_workflow "dev-schedule.yml"
trigger_workflow "dev-channelManagerX.yml"





