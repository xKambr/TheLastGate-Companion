// Prints one server data table as JSON. build_data.py compiles it once per table, with
// TABLE_SOURCE naming the server file that defines the table and DUMP_* choosing the output.
// Functions the server file calls elsewhere are left unresolved, because none of them run.
#include <stdio.h>
#include <string.h>
#include TABLE_SOURCE

static void text(const char *value)
{
	putchar('"');
	for (; value && *value; value++)
	{
		unsigned char c = *value;
		if (c == '%' && value[1] == '%') value++;
		if (c == '"' || c == '\\') printf("\\%c", c);
		else if (c < 32) printf("\\u%04x", c);
		else if (c > 126) printf("\\u%04x", c);
		else putchar(c);
	}
	putchar('"');
}

static void field(const char *name, const char *value)
{
	printf(",\"%s\":", name);
	text(value);
}

#define COUNT(table) ((int)(sizeof(table) / sizeof((table)[0])))

int main(void)
{
	int n, k;
	printf("[");
#ifdef DUMP_SKILLS
	for (n = 0; n < COUNT(skilltab); n++)
	{
		if (!skilltab[n].name[0]) continue;
		printf("%s{\"id\":%d,\"sortKey\":%d", n ? "," : "", skilltab[n].nr, skilltab[n].sortkey);
		field("name", skilltab[n].name);
		field("description", skilltab[n].desc);
		field("altName", skilltab[n].alt_name);
		field("altDescription", skilltab[n].alt_desc);
		printf(",\"attributes\":[%d,%d,%d]}\n", skilltab[n].attrib[0], skilltab[n].attrib[1], skilltab[n].attrib[2]);
	}
#endif
#ifdef DUMP_TREES
	for (n = 0; n < COUNT(sk_tree); n++)
		for (k = 0; k < 12; k++)
		{
			printf("%s{\"tree\":%d,\"node\":%d,\"icon\":%d", n + k ? "," : "", n, k, sk_tree[n][k].icon);
			field("name", sk_tree[n][k].name);
			field("line1", sk_tree[n][k].dsc1);
			field("line2", sk_tree[n][k].dsc2);
			printf("}\n");
		}
#endif
#ifdef DUMP_CORRUPTORS
	for (n = 0; n < COUNT(sk_corrupt); n++)
	{
		printf("%s{\"index\":%d,\"icon\":%d", n ? "," : "", n, sk_corrupt[n].icon);
		field("name", sk_corrupt[n].name);
		field("line1", sk_corrupt[n].dsc1);
		field("line2", sk_corrupt[n].dsc2);
		printf("}\n");
	}
#endif
#ifdef DUMP_STATS
	for (n = 0; n < COUNT(metaStats); n++)
	{
		printf("%s{\"index\":%d", n ? "," : "", n);
		field("name", metaStats[n].name);
		field("unit", metaStats[n].affix);
		field("description", metaStats[n].desc);
		printf("}\n");
	}
#endif
#ifdef DUMP_AREAS
	for (n = 0; n < COUNT(area); n++)
	{
		printf("%s{\"x1\":%d,\"y1\":%d,\"x2\":%d,\"y2\":%d", n ? "," : "", area[n].x1, area[n].y1, area[n].x2, area[n].y2);
		field("name", area[n].name);
		printf("}\n");
	}
#endif
#ifdef DUMP_WAYPOINTS
	for (n = 0; n < COUNT(waypoint); n++)
	{
		printf("%s{\"id\":%d,\"x\":%d,\"y\":%d", n ? "," : "", n, waypoint[n].x, waypoint[n].y);
		field("name", waypoint[n].name);
		field("description", waypoint[n].desc);
		printf("}\n");
	}
#endif
#ifdef DUMP_DIALOGUE
	for (n = 0; n < COUNT(know); n++)
	{
		printf("%s{\"area\":%d,\"npc\":%d,\"difficulty\":%d,\"special\":%d,\"words\":[", n ? "," : "",
			know[n].area, know[n].temp, know[n].value, know[n].special);
		for (k = 0; k < 20 && know[n].word[k]; k++) { if (k) printf(","); text(know[n].word[k]); }
		printf("]");
		field("answer", know[n].answer);
		printf("}\n");
	}
#endif
#ifdef DUMP_RANKS
	for (n = 0; n < RANKS; n++)
	{
		printf("%s{\"rank\":%d,\"expRequired\":%d", n ? "," : "", n, n ? rank2points(n - 1) : 0);
		field("name", rank_name[n]);
		printf("}\n");
	}
#endif
#ifdef DUMP_CLASSES
	for (n = 0; n < COUNT(class_name); n++) { if (n) printf(","); text(class_name[n]); }
#endif
#ifdef DUMP_ENEMIES
	for (n = 1; n < COUNT(npc_class); n++)
	{
		printf("%s{\"id\":%d", n > 1 ? "," : "", n);
		field("name", npc_class[n].name);
		printf("}\n");
	}
#endif
#ifdef DUMP_CHALLENGES
	for (n = 0, k = 0; n < COUNT(season_challenge); n++)
		if (season_challenge[n].name[0]) { if (k++) printf(","); text(season_challenge[n].name); }
#endif
	printf("]\n");
	return 0;
}
