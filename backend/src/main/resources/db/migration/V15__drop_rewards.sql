-- Card rewards are no longer part of the app: their two tables (each card's programme and its special rates) and
-- the switch that turned the feature on or off are removed. This deletes that data; the automatic backup taken
-- before upgrading still has it.

drop table if exists reward_rule;
drop table if exists reward_program;

delete from app_setting where key = 'feature.rewards';
