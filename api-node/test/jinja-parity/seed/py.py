import json,sys,jinja2
env=jinja2.Environment()
out=[]
for t in json.load(open(sys.argv[1])):
    try: env.parse(t); out.append(None)
    except jinja2.TemplateSyntaxError as e: out.append(str(e))
print(json.dumps(out))
