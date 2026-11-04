import { NextResponse } from "next/server";
import { getSupabaseClient, type UserMistakeRecord } from "@/lib/supabase";

export async function GET(request: Request) {
  try {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return NextResponse.json({ mistakes: [] });
    }

    const { searchParams } = new URL(request.url);
    const dueOnly = searchParams.get("dueOnly") === "true";

    let query = supabase
      .from("user_mistakes")
      .select("*")
      .order("created_at", { ascending: false });

    if (dueOnly) {
      query = query.lte("next_review_at", new Date().toISOString());
    }

    const { data, error } = await query;

    if (error) {
      // Fallback if next_review_at column is not migrated yet in user's DB
      if (dueOnly && error.message.includes("next_review_at")) {
        const fallback = await supabase
          .from("user_mistakes")
          .select("*")
          .order("created_at", { ascending: false });
        return NextResponse.json({ mistakes: fallback.data || [] });
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ mistakes: data || [] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unexpected error" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      user_id = "default_candidate",
      wrong_text,
      correct_text,
      category = "Grammar",
      explanation = "",
      next_review_at,
    } = body as Partial<UserMistakeRecord>;

    if (!wrong_text || !correct_text) {
      return NextResponse.json(
        { error: "wrong_text and correct_text are required." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Supabase client is not configured in environment variables." },
        { status: 500 }
      );
    }

    const record: UserMistakeRecord = {
      user_id,
      wrong_text,
      correct_text,
      category,
      explanation,
      next_review_at: next_review_at || new Date().toISOString(),
    };

    let { data, error } = await supabase
      .from("user_mistakes")
      .insert([record])
      .select()
      .single();

    // Graceful retry without next_review_at if column is not yet added in user's table
    if (error && error.message.includes("next_review_at")) {
      const { next_review_at: _unused, ...basicRecord } = record;
      void _unused;
      const retry = await supabase
        .from("user_mistakes")
        .insert([basicRecord])
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ saved: true, mistake: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unexpected error" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { id, next_review_at } = body as {
      id?: string;
      next_review_at?: string;
    };

    if (!id || !next_review_at) {
      return NextResponse.json(
        { error: "id and next_review_at are required." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Supabase client is not configured." },
        { status: 500 }
      );
    }

    const { data, error } = await supabase
      .from("user_mistakes")
      .update({ next_review_at })
      .eq("id", id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ updated: true, mistake: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unexpected error" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { error: "Mistake id is required." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Supabase client is not configured." },
        { status: 500 }
      );
    }

    const { error } = await supabase
      .from("user_mistakes")
      .delete()
      .eq("id", id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unexpected error" },
      { status: 500 }
    );
  }
}
