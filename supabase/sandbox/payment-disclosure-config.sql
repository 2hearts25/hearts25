-- ONLY sandbox project gotxvmkchrptrdvukxzb. Never apply to production.
update h2h_billing.release_controls set environment='sandbox',collections_enabled=true where singleton;
