export const lastDayModule = {
  title: "Last Day Wrap Up",
  topic: "Program Reflection",
  board: "last-day",
  summary:
    "Bring together your projects, reflect on your growth, and help shape the next Ignite Her cohort.",
  badgeName: "Program Finisher",
  badgeIcon: "🏅",
  badgeDescription:
    "Completed the Ignite Her portfolio, reflection, and program survey.",
  contentJson: JSON.stringify([
    {
      type: "text",
      text: "Open your private Last Day Wrap Up workspace to complete your portfolio and program survey.",
    },
  ]),
  criteria: {
    create: [
      {
        label: "Portfolio and reflection completed",
        description: "Submitted the private project portfolio.",
        checkType: "RUBRIC",
        required: true,
        order: 0,
      },
      {
        label: "Program survey submitted",
        description:
          "Submitted the private program survey. Answers are director-only.",
        checkType: "RUBRIC",
        required: true,
        order: 1,
      },
    ],
  },
};
