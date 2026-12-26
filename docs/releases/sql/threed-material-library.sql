BEGIN;
CREATE TABLE "threed_material_library" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" varchar(96) NOT NULL,
	"kind" text NOT NULL,
	"items" jsonb NOT NULL,
	"is_public" boolean DEFAULT false NOT NULL,
	"shared_project_id" integer,
	"revision" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "threed_material_library_revision" CHECK ("threed_material_library"."revision" > 0),
	CONSTRAINT "threed_material_library_visibility" CHECK (not "threed_material_library"."is_public" or "threed_material_library"."shared_project_id" is null),
	CONSTRAINT "threed_material_library_entry" CHECK (length(trim("threed_material_library"."name")) > 0 and jsonb_typeof("threed_material_library"."items") = 'array' and (
    ("threed_material_library"."kind" = 'Material' and jsonb_array_length("threed_material_library"."items") = 1) or
    ("threed_material_library"."kind" = 'Assembly' and jsonb_array_length("threed_material_library"."items") between 2 and 200)
  ))
);

ALTER TABLE "threed_material_library" ADD CONSTRAINT "threed_material_library_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "threed_material_library" ADD CONSTRAINT "threed_material_library_shared_project_id_project_id_fk" FOREIGN KEY ("shared_project_id") REFERENCES "public"."project"("id") ON DELETE set null ON UPDATE no action;
CREATE INDEX "threed_material_library_owner" ON "threed_material_library" USING btree ("user_id","id");
CREATE INDEX "threed_material_library_shared" ON "threed_material_library" USING btree ("shared_project_id");
CREATE INDEX "threed_material_library_public" ON "threed_material_library" USING btree ("id") WHERE "threed_material_library"."is_public";
COMMIT;
