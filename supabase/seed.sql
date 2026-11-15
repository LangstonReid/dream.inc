-- Reference data only. No users, profiles, events, or fake outcomes.
insert into public.modality_compat(dream_modality,give_modality,weight)
select x,x,1 from unnest(array['money','intro','conversation','ongoing','work','access','commitment']) x
on conflict do nothing;
insert into public.modality_compat values
('intro','commitment',.8),('intro','conversation',.5),('conversation','ongoing',.8),
('commitment','intro',.6),('work','conversation',.3),('access','intro',.4)
on conflict do nothing;
insert into public.category_adjacency(dream_category,give_category,weight)
select x,x,1 from unnest(array['investors','customers','cofounder','hiring','job','mentor','feedback','learning','intro','advice','help','partners','collab','space_tools','stage','life','impact']) x
on conflict do nothing;
insert into public.category_adjacency(dream_category,give_category,weight) values
('investors','intro',.7),('intro','investors',.6),('hiring','intro',.5),('job','hiring',.9),
('mentor','advice',.6),('advice','mentor',.7),('feedback','advice',.5),('customers','partners',.5),
('partners','customers',.5),('help','collab',.4) on conflict do nothing;
insert into public.category_adjacency(dream_category,give_category,weight,counter_side,note) values
('hiring','job',.9,'dream','Shared goal; not a capacity-backed give'),
('job','hiring',.9,'dream','Shared goal; not a capacity-backed give'),
('cofounder','cofounder',.8,'dream','Shared goal'),
('collab','collab',.8,'dream','Shared goal'),
('customers','partners',.5,'dream','Shared goal'),
('partners','customers',.5,'dream','Shared goal') on conflict do nothing;

-- TODO: The repository has coaching chips, not the proposed 17 full slot
-- templates. These curated starting terms require organizer/domain review.
-- Do not manufacture UI templates or present these weights as validated.
insert into public.taxonomy_terms(id,kind,canonical,synonyms)
select 'domain-'||x,'domain',initcap(replace(x,'-',' ')),array[replace(x,'-',' ')]
from unnest(string_to_array(
'software,saas,enterprise-software,consumer-software,developer-tools,open-source,cloud-computing,cybersecurity,data-science,data-engineering,analytics,artificial-intelligence,machine-learning,robotics,automation,semiconductors,hardware,internet-of-things,mobile-apps,web-development,product-design,graphic-design,brand-design,user-research,accessibility,design-systems,architecture,interior-design,industrial-design,manufacturing,supply-chain,logistics,transportation,mobility,automotive,aerospace,aviation,maritime,energy,renewable-energy,solar,wind,batteries,climate,carbon-removal,sustainability,circular-economy,agriculture,food,food-technology,hospitality,restaurants,travel,tourism,real-estate,construction,property-technology,finance,fintech,banking,payments,insurance,accounting,tax,venture-capital,private-equity,angel-investing,fundraising,wealth-management,legal,compliance,government,public-policy,civic-technology,education,education-technology,higher-education,k12,workforce-training,coaching,mentoring,healthcare,digital-health,biotechnology,pharmaceuticals,medical-devices,mental-health,wellness,fitness,sports,nutrition,senior-care,childcare,nonprofit,philanthropy,social-impact,community-building,volunteering,arts,culture,music,film,television,photography,writing,publishing,journalism,media,advertising,marketing,growth-marketing,content-marketing,search-marketing,social-media,public-relations,communications,sales,business-development,partnerships,customer-success,customer-support,ecommerce,retail,fashion,beauty,consumer-goods,luxury,marketplaces,subscriptions,human-resources,recruiting,talent-development,future-of-work,remote-work,operations,project-management,product-management,strategy,consulting,research,scientific-research,mathematics,statistics,psychology,sociology,linguistics,history,philosophy,space,quantum-computing,telecommunications,networking,databases,storage,testing,quality-assurance,gaming,esports,virtual-reality,augmented-reality,blockchain,cryptography,privacy,trust-and-safety',',')) x
on conflict do nothing;
insert into public.taxonomy_terms(id,kind,canonical,synonyms)
select 'role-'||x,'role',initcap(replace(x,'-',' ')),array[replace(x,'-',' ')]
from unnest(string_to_array(
'founder,cofounder,chief-executive,chief-operating-officer,chief-technology-officer,chief-financial-officer,chief-marketing-officer,chief-product-officer,investor,angel-investor,venture-partner,fund-manager,advisor,mentor,coach,board-member,operator,entrepreneur,software-engineer,frontend-engineer,backend-engineer,fullstack-engineer,mobile-engineer,data-engineer,data-scientist,machine-learning-engineer,devops-engineer,security-engineer,quality-engineer,engineering-manager,technical-lead,architect,product-manager,product-designer,user-researcher,graphic-designer,brand-designer,creative-director,ux-writer,content-strategist,marketer,growth-marketer,sales-representative,account-executive,sales-leader,business-developer,partnerships-manager,customer-success-manager,customer-support-specialist,recruiter,hiring-manager,people-manager,human-resources-manager,talent-lead,lawyer,accountant,financial-analyst,consultant,strategist,project-manager,program-manager,operations-manager,community-manager,event-organizer,nonprofit-leader,volunteer,teacher,professor,student,researcher,scientist,doctor,nurse,therapist,writer,editor,journalist,photographer,filmmaker,musician,artist,designer,small-business-owner,freelancer,contractor,job-seeker,career-changer,intern',',')) x on conflict do nothing;
insert into public.taxonomy_terms(id,kind,canonical,synonyms) values
('stage-idea','stage','Idea',array['idea','starting something new']),
('stage-early','stage','Early stage',array['early stage','pre-seed']),
('stage-seed','stage','Seed',array['seed']),
('stage-growth','stage','Growth',array['growing','scaleup']),
('stage-established','stage','Established',array['established']),
('geo-remote','geo','Remote',array['remote','online'])
on conflict do nothing;
update public.taxonomy_terms set synonyms=synonyms||array['investors','funding'] where id='role-investor';
update public.taxonomy_terms set synonyms=synonyms||array['technical people','developers'] where id='role-software-engineer';
update public.taxonomy_terms set synonyms=synonyms||array['hiring managers'] where id='role-hiring-manager';
update public.taxonomy_terms set synonyms=synonyms||array['creative people'] where id='role-designer';
-- Standard slot reference maps for the proposed category templates.
-- TODO: Replace generic identity-category assumptions with reviewed template
-- mappings as the actual 17 template definitions become available.
insert into public.chip_tag_map(template_id,slot,chip_text,labels)
select c,'what',c,jsonb_build_object('category',c,'category_source','user','modality',
  case when c='investors' then 'money' when c in ('intro','customers','hiring','job','partners') then 'intro'
    when c in ('cofounder','collab') then 'commitment' when c='help' then 'work'
    when c in ('space_tools','stage') then 'access' when c in ('mentor','learning') then 'ongoing' else 'conversation' end)
from unnest(array['investors','customers','cofounder','hiring','job','mentor','feedback','learning','intro','advice','help','partners','collab','space_tools','stage','life','impact']) c
on conflict do nothing;
insert into public.chip_tag_map(template_id,slot,chip_text,labels)
select c,'who',t.canonical,jsonb_build_object('who_tags',array[t.id],'provider_tags',array[t.id])
from (select distinct template_id c from public.chip_tag_map) a cross join public.taxonomy_terms t where t.kind='role'
on conflict do nothing;
insert into public.chip_tag_map(template_id,slot,chip_text,labels)
select c,'domain',t.canonical,jsonb_build_object('domain_tags',array[t.id])
from (select distinct template_id c from public.chip_tag_map) a cross join public.taxonomy_terms t where t.kind='domain'
on conflict do nothing;

-- Exact labels currently present in the coaching UI. These are factual chip
-- translations, not a redesign of that UI or an assertion about expertise.
insert into public.chip_tag_map(template_id,slot,chip_text,labels) values
('coach-situation','situation','Starting something new','{"stage_tags":["stage-idea"]}'),
('coach-situation','situation','Growing something I already run','{"stage_tags":["stage-growth"]}'),
('coach-situation','situation','Finding my next role','{"category":"job","category_source":"user"}'),
('coach-situation','situation','Switching careers','{"category":"job","category_source":"user"}'),
('coach-situation','situation','Learning a new skill','{"category":"learning","category_source":"user"}'),
('coach-situation','situation','Building my network','{"category":"intro","category_source":"user"}'),
('coach-situation','situation','Raising money','{"category":"investors","category_source":"user"}'),
('coach-situation','situation','Something else','{}'),
('coach-hardest','hardest','Finding customers','{"category":"customers","category_source":"user"}'),
('coach-hardest','hardest','Finding the right people','{"category":"intro","category_source":"user"}'),
('coach-hardest','hardest','Knowing what to do next','{"category":"advice","category_source":"user"}'),
('coach-hardest','hardest','Confidence','{"category":"life","category_source":"user"}'),
('coach-hardest','hardest','Time','{"category":"help","category_source":"user"}'),
('coach-hardest','hardest','Money','{"category":"investors","category_source":"user"}'),
('coach-hardest','hardest','Skills I don''t have yet','{"category":"learning","category_source":"user"}'),
('coach-hardest','hardest','Getting in front of decision makers','{"category":"intro","category_source":"user"}'),
('coach-progress','progress','My first paying customer','{"category":"customers","category_source":"user"}'),
('coach-progress','progress','A job offer or interview','{"category":"job","category_source":"user"}'),
('coach-progress','progress','A mentor I talk to regularly','{"category":"mentor","category_source":"user","modality":"ongoing"}'),
('coach-progress','progress','A cofounder or collaborator','{"category":"cofounder","category_source":"user"}'),
('coach-progress','progress','Funding conversations','{"category":"investors","category_source":"user"}'),
('coach-progress','progress','A finished first version of something','{"category":"help","category_source":"user"}'),
('coach-progress','progress','Clarity on my direction','{"category":"advice","category_source":"user"}'),
('coach-people','people','Someone who has done this before','{"category":"advice","category_source":"user"}'),
('coach-people','people','Potential customers','{"category":"customers","category_source":"user"}'),
('coach-people','people','Investors','{"who_tags":["role-investor"]}'),
('coach-people','people','Hiring managers','{"who_tags":["role-hiring-manager"]}'),
('coach-people','people','Technical people','{"who_tags":["role-software-engineer"]}'),
('coach-people','people','Creative people','{"who_tags":["role-designer"]}'),
('coach-people','people','Operators','{"who_tags":["role-operator"]}'),
('coach-people','people','Peers at my stage','{}')
on conflict do nothing;
